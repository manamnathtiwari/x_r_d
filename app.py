"""
XRD Plot Analyzer - Professional Web Application
Origin-level plotting with advanced editing capabilities
"""

from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
import numpy as np
import pandas as pd
import io
import base64
import json
from pathlib import Path

# Import custom modules
from modules.data_loader import load_asc_xrd, load_peaks_from_ref_rtf
from modules.baseline_subtraction import als_baseline_subtraction, simple_background_subtract
from modules.plot_processor import smooth_moving_average
from modules.peak_detection import detect_peaks_advanced, filter_peaks_by_intensity, refine_peak_positions
from modules.plot_comparison import (create_stacked_plot_data, create_overlay_plot_data, 
                                      create_difference_plot_data, calculate_pattern_similarity,
                                      find_vertical_crosshair_values)
from modules.peak_matching import (match_peaks_across_datasets, detect_peaks_for_multiple_datasets,
                                    get_peak_color_by_commonality)
from modules.auto_peak_detection import auto_detect_peaks_intelligent, suggest_sensitivity_level
import time

app = Flask(__name__)
CORS(app)

# Store data in memory (in production, use Redis or database)
data_store = {
    'asc_files': {},
    'rtf_files': {},
    'processed_data': {},
    'session_start': time.time(),  # Track when session started
    'current_session_files': {     # Track files uploaded in current session
        'asc': set(),
        'rtf': set()
    }
}


@app.route('/')
def index():
    """Render main application page"""
    return render_template('index.html')


@app.route('/peak-editor')
def peak_editor():
    """Render peak labeling editor page"""
    return render_template('peak_editor.html')


@app.route('/api/upload/asc', methods=['POST'])
def upload_asc():
    """Upload and process ASC files"""
    try:
        files = request.files.getlist('files')
        
        if not files:
            return jsonify({'error': 'No files uploaded'}), 400
        
        results = []
        
        for file in files:
            file_bytes = file.read()
            filename = file.filename
            
            # Parse ASC file
            two_theta, intensity = load_asc_xrd(file_bytes)
            
            # Store in memory
            file_id = f"asc_{len(data_store['asc_files'])}"
            data_store['asc_files'][file_id] = {
                'filename': filename,
                'two_theta': two_theta.tolist(),
                'intensity': intensity.tolist(),
                'original_intensity': intensity.tolist()
            }
            
            # Track in current session
            data_store['current_session_files']['asc'].add(file_id)
            
            results.append({
                'id': file_id,
                'filename': filename,
                'points': len(two_theta),
                'range': [float(two_theta.min()), float(two_theta.max())]
            })
        
        return jsonify({
            'success': True,
            'files': results
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/upload/rtf', methods=['POST'])
def upload_rtf():
    """Upload and process RTF peak files"""
    try:
        files = request.files.getlist('files')
        
        if not files:
            return jsonify({'error': 'No files uploaded'}), 400
        
        results = []
        
        for file in files:
            file_bytes = file.read()
            filename = file.filename
            
            # Parse RTF file
            peaks_df = load_peaks_from_ref_rtf(file_bytes)
            
            # Store in memory
            file_id = f"rtf_{len(data_store['rtf_files'])}"
            data_store['rtf_files'][file_id] = {
                'filename': filename,
                'peaks': peaks_df.to_dict('records')
            }
            
            # Track in current session
            data_store['current_session_files']['rtf'].add(file_id)
            
            results.append({
                'id': file_id,
                'filename': filename,
                'peak_count': len(peaks_df)
            })
        
        return jsonify({
            'success': True,
            'files': results
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/data/list', methods=['GET'])
def list_data():
    """List all uploaded files from current session only"""
    # Only return files from current session
    current_asc_ids = data_store['current_session_files']['asc']
    current_rtf_ids = data_store['current_session_files']['rtf']
    
    asc_list = [
        {'id': k, **v, 'intensity': None, 'original_intensity': None}  # Don't send full data
        for k, v in data_store['asc_files'].items()
        if k in current_asc_ids
    ]
    
    rtf_list = [
        {'id': k, **v}
        for k, v in data_store['rtf_files'].items()
        if k in current_rtf_ids
    ]
    
    return jsonify({
        'asc_files': asc_list,
        'rtf_files': rtf_list
    })


@app.route('/api/data/get', methods=['POST'])
def get_data():
    """Get data for selected ASC files"""
    try:
        data = request.json
        file_ids = data.get('file_ids', [])
        combine = data.get('combine', False)
        
        if not file_ids:
            return jsonify({'error': 'No files selected'}), 400
        
        results = []
        
        for file_id in file_ids:
            if file_id not in data_store['asc_files']:
                continue
            
            file_data = data_store['asc_files'][file_id]
            
            results.append({
                'id': file_id,
                'filename': file_data['filename'],
                'two_theta': file_data['two_theta'],
                'intensity': file_data['intensity']
            })
        
        # If combine mode, create combined dataset
        if combine and len(results) > 1:
            # Find common 2θ range
            all_two_theta = [np.array(r['two_theta']) for r in results]
            min_theta = max(tt.min() for tt in all_two_theta)
            max_theta = min(tt.max() for tt in all_two_theta)
            
            # Create common grid
            common_theta = np.linspace(min_theta, max_theta, 1000)
            combined_intensity = np.zeros_like(common_theta)
            
            for r in results:
                intensity_interp = np.interp(
                    common_theta,
                    np.array(r['two_theta']),
                    np.array(r['intensity'])
                )
                combined_intensity += intensity_interp
            
            combined_intensity /= len(results)
            
            results.append({
                'id': 'combined',
                'filename': 'Combined',
                'two_theta': common_theta.tolist(),
                'intensity': combined_intensity.tolist()
            })
        
        return jsonify({
            'success': True,
            'data': results
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/process/baseline', methods=['POST'])
def process_baseline():
    """Apply baseline subtraction"""
    try:
        data = request.json
        file_id = data.get('file_id')
        method = data.get('method', 'als')
        params = data.get('params', {})
        
        if file_id not in data_store['asc_files']:
            return jsonify({'error': 'File not found'}), 404
        
        file_data = data_store['asc_files'][file_id]
        intensity = np.array(file_data['original_intensity'])
        
        if method == 'als':
            lam = params.get('lambda', 1e6)
            p = params.get('p', 0.001)
            niter = params.get('niter', 10)
            
            baseline = als_baseline_subtraction(intensity, lam=lam, p=p, niter=niter)
            corrected = intensity - baseline
        
        elif method == 'simple':
            window = params.get('window', 80)
            corrected = simple_background_subtract(intensity, window=window)
        
        else:
            return jsonify({'error': 'Unknown method'}), 400
        
        # Apply smoothing if requested
        if params.get('smooth', False):
            smooth_window = params.get('smooth_window', 5)
            corrected = smooth_moving_average(corrected, window=smooth_window)
        
        # Ensure no negative values
        corrected[corrected < 0] = 0
        
        # Update stored data
        file_data['intensity'] = corrected.tolist()
        
        return jsonify({
            'success': True,
            'intensity': corrected.tolist()
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/match', methods=['POST'])
def match_peaks():
    """Match RTF peaks to XRD data"""
    try:
        from modules.peak_labeler import PeakLabeler
        
        data = request.json
        asc_id = data.get('asc_id')
        rtf_id = data.get('rtf_id')
        intensity_threshold = data.get('intensity_threshold', 8.0)
        group_tolerance = data.get('group_tolerance', 0.3)
        search_range = data.get('search_range', 0.5)
        
        if asc_id not in data_store['asc_files']:
            return jsonify({'error': 'ASC file not found'}), 404
        
        if rtf_id not in data_store['rtf_files']:
            return jsonify({'error': 'RTF file not found'}), 404
        
        asc_data = data_store['asc_files'][asc_id]
        rtf_data = data_store['rtf_files'][rtf_id]
        
        # Create peak labeler with automatic baseline subtraction
        labeler = PeakLabeler(
            np.array(asc_data['two_theta']),
            np.array(asc_data['intensity']),
            auto_baseline=True  # Apply baseline correction
        )
        
        # Match RTF peaks
        peaks_df = pd.DataFrame(rtf_data['peaks'])
        matched_peaks = labeler.match_rtf_peaks(
            peaks_df,
            intensity_threshold,
            group_tolerance,
            search_range
        )
        
        # Store labeler
        peak_labelers[asc_id] = labeler
        
        # Update stored intensity with baseline-corrected values
        data_store['asc_files'][asc_id]['intensity'] = labeler.intensity.tolist()
        
        return jsonify({
            'success': True,
            'peaks': matched_peaks,
            'baseline_applied': labeler.baseline_applied
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


def group_hkl_labels(peaks_df, group_tolerance=0.3):
    """Group reflections with similar 2θ within tolerance"""
    if peaks_df is None or len(peaks_df) == 0:
        return []
    
    df = peaks_df.sort_values("TwoTheta_deg").reset_index(drop=True)
    
    groups = []
    current_group = {"labels": [], "positions": [], "max_intensity": 0}
    
    for _, row in df.iterrows():
        tt = row["TwoTheta_deg"]
        hkl = f"({int(row['h'])}{int(row['k'])}{int(row['l'])})"
        intensity = row["I_percent"]
        
        if len(current_group["positions"]) == 0:
            current_group["labels"].append(hkl)
            current_group["positions"].append(tt)
            current_group["max_intensity"] = intensity
        else:
            group_center = np.mean(current_group["positions"])
            if abs(tt - group_center) <= group_tolerance:
                current_group["labels"].append(hkl)
                current_group["positions"].append(tt)
                if intensity > current_group["max_intensity"]:
                    current_group["max_intensity"] = intensity
            else:
                if len(current_group["labels"]) > 0:
                    groups.append({
                        "position": np.mean(current_group["positions"]),
                        "labels": current_group["labels"].copy(),
                        "intensity": current_group["max_intensity"]
                    })
                current_group = {
                    "labels": [hkl],
                    "positions": [tt],
                    "max_intensity": intensity
                }
    
    if len(current_group["labels"]) > 0:
        groups.append({
            "position": np.mean(current_group["positions"]),
            "labels": current_group["labels"].copy(),
            "intensity": current_group["max_intensity"]
        })
    
    return groups


# Store peak labelers for each file
peak_labelers = {}


@app.route('/api/peaks/detect', methods=['POST'])
def detect_peaks_auto():
    """Automatically detect peaks in XRD data"""
    try:
        from modules.peak_labeler import PeakLabeler
        
        data = request.json
        file_id = data.get('file_id')
        prominence = data.get('prominence', 5.0)
        min_distance = data.get('min_distance', 5)
        height_threshold = data.get('height_threshold', 10.0)
        
        if file_id not in data_store['asc_files']:
            return jsonify({'error': 'File not found'}), 404
        
        file_data = data_store['asc_files'][file_id]
        
        # Create peak labeler
        labeler = PeakLabeler(
            np.array(file_data['two_theta']),
            np.array(file_data['intensity'])
        )
        
        # Detect peaks
        detected = labeler.detect_peaks(prominence, min_distance, height_threshold)
        
        # Store labeler
        peak_labelers[file_id] = labeler
        
        return jsonify({
            'success': True,
            'peaks': detected,
            'count': len(detected)
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/detect/smart', methods=['POST'])
def detect_peaks_smart():
    """Automatically detect peaks with intelligent parameter selection"""
    try:
        from modules.peak_labeler import PeakLabeler
        
        data = request.json
        file_id = data.get('file_id')
        
        if file_id not in data_store['asc_files']:
            return jsonify({'error': 'File not found'}), 404
        
        file_data = data_store['asc_files'][file_id]
        
        # Create peak labeler with automatic baseline subtraction
        labeler = PeakLabeler(
            np.array(file_data['two_theta']),
            np.array(file_data['intensity']),
            auto_baseline=True  # Automatically apply ALS baseline subtraction
        )
        
        # Use smart detection
        detected = labeler.smart_detect_peaks()
        
        # Store labeler
        peak_labelers[file_id] = labeler
        
        # Also update the stored intensity data with baseline-corrected values
        data_store['asc_files'][file_id]['intensity'] = labeler.intensity.tolist()
        
        return jsonify({
            'success': True,
            'peaks': detected,
            'count': len(detected),
            'baseline_applied': labeler.baseline_applied
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/manual/add', methods=['POST'])
def add_manual_peak():
    """Add a manual peak label"""
    try:
        data = request.json
        file_id = data.get('file_id')
        position = data.get('position')
        label = data.get('label')
        
        if file_id not in peak_labelers:
            return jsonify({'error': 'Peak labeler not initialized'}), 400
        
        labeler = peak_labelers[file_id]
        peak = labeler.add_manual_peak(position, label)
        
        return jsonify({
            'success': True,
            'peak': peak
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/update', methods=['POST'])
def update_peak():
    """Update peak position or label"""
    try:
        data = request.json
        file_id = data.get('file_id')
        peak_index = data.get('peak_index')
        peak_type = data.get('peak_type', 'matched')
        
        if file_id not in peak_labelers:
            return jsonify({'error': 'Peak labeler not initialized'}), 400
        
        labeler = peak_labelers[file_id]
        
        # Update position if provided
        if 'new_position' in data:
            labeler.update_peak_position(peak_index, data['new_position'], peak_type)
        
        # Update labels if provided
        if 'new_labels' in data:
            labeler.update_peak_label(peak_index, data['new_labels'], peak_type)
        
        return jsonify({'success': True})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/remove', methods=['POST'])
def remove_peak():
    """Remove a peak"""
    try:
        data = request.json
        file_id = data.get('file_id')
        peak_index = data.get('peak_index')
        peak_type = data.get('peak_type', 'matched')
        
        if file_id not in peak_labelers:
            return jsonify({'error': 'Peak labeler not initialized'}), 400
        
        labeler = peak_labelers[file_id]
        labeler.remove_peak(peak_index, peak_type)
        
        return jsonify({'success': True})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/toggle', methods=['POST'])
def toggle_peak_visibility():
    """Toggle peak visibility"""
    try:
        data = request.json
        file_id = data.get('file_id')
        peak_index = data.get('peak_index')
        peak_type = data.get('peak_type', 'matched')
        
        if file_id not in peak_labelers:
            return jsonify({'error': 'Peak labeler not initialized'}), 400
        
        labeler = peak_labelers[file_id]
        labeler.toggle_peak_visibility(peak_index, peak_type)
        
        return jsonify({'success': True})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/peaks/export', methods=['POST'])
def export_peak_list():
    """Export peak list as CSV"""
    try:
        data = request.json
        file_id = data.get('file_id')
        
        if file_id not in peak_labelers:
            return jsonify({'error': 'Peak labeler not initialized'}), 400
        
        labeler = peak_labelers[file_id]
        df = labeler.export_peak_list()
        
        # Convert to CSV
        csv_data = df.to_csv(index=False)
        
        return jsonify({
            'success': True,
            'csv': csv_data,
            'peaks': df.to_dict('records')
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/detect-peaks', methods=['POST'])
def detect_peaks():
    """Detect peaks in XRD data with advanced controls"""
    try:
        data = request.json
        file_id = data.get('file_id')
        params = data.get('params', {})
        auto_mode = data.get('auto', False)
        
        if file_id not in data_store['asc_files']:
            return jsonify({'error': 'File not found'}), 404
        
        file_data = data_store['asc_files'][file_id]
        two_theta = np.array(file_data['two_theta'])
        intensity = np.array(file_data['intensity'])
        
        # Auto mode: use intelligent detection
        if auto_mode:
            sensitivity = params.get('sensitivity', 'medium')
            peaks_data = auto_detect_peaks_intelligent(two_theta, intensity, sensitivity)
        else:
            # Manual mode: use provided parameters
            peaks_data = detect_peaks_advanced(two_theta, intensity, params)
            
            # Apply intensity filter if requested
            min_intensity_percent = params.get('min_intensity_percent', 5)
            if min_intensity_percent > 0:
                peaks_data = filter_peaks_by_intensity(peaks_data, min_intensity_percent)
            
            # Refine peak positions if requested
            if params.get('refine', False):
                refined_theta, refined_intensity = refine_peak_positions(
                    two_theta, intensity, peaks_data['peaks']
                )
                peaks_data['two_theta_peaks'] = refined_theta
                peaks_data['intensity_peaks'] = refined_intensity
        
        return jsonify({
            'success': True,
            'peaks': peaks_data,
            'auto_mode': auto_mode
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/detect-peaks-multi', methods=['POST'])
def detect_peaks_multi():
    """Detect and match peaks across multiple datasets"""
    try:
        data = request.json
        file_ids = data.get('file_ids', [])
        params = data.get('params', {})
        tolerance = data.get('tolerance', 0.1)  # 2θ tolerance for matching
        auto_mode = data.get('auto', False)
        
        print(f"DEBUG: detect_peaks_multi called with file_ids: {file_ids}")
        print(f"DEBUG: auto_mode: {auto_mode}, params: {params}")
        print(f"DEBUG: Available files in data_store: {list(data_store['asc_files'].keys())}")
        
        if not file_ids:
            return jsonify({'error': 'No files selected'}), 400
        
        # Detect peaks for all datasets
        datasets_peaks = detect_peaks_for_multiple_datasets(file_ids, data_store, params, auto_mode)
        
        print(f"DEBUG: datasets_peaks returned {len(datasets_peaks)} datasets")
        
        if not datasets_peaks:
            return jsonify({'error': 'No valid datasets found'}), 404
        
        # Match peaks across datasets
        match_result = match_peaks_across_datasets(datasets_peaks, tolerance)
        
        # Format response
        return jsonify({
            'success': True,
            'datasets_peaks': datasets_peaks,
            'match_result': match_result,
            'tolerance': tolerance
        })
    
    except Exception as e:
        print(f"ERROR in detect_peaks_multi: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500



@app.route('/api/create-multi-plot', methods=['POST'])
def create_multi_plot():
    """Create stacked, overlay, or difference plot from multiple datasets"""
    try:
        data = request.json
        file_ids = data.get('file_ids', [])
        plot_mode = data.get('mode', 'overlay')  # 'stacked', 'overlay', or 'difference'
        params = data.get('params', {})
        
        if not file_ids:
            return jsonify({'error': 'No files selected'}), 400
        
        # Gather datasets
        datasets = []
        for file_id in file_ids:
            if file_id in data_store['asc_files']:
                file_data = data_store['asc_files'][file_id]
                datasets.append({
                    'two_theta': file_data['two_theta'],
                    'intensity': file_data['intensity'],
                    'filename': file_data['filename']
                })
        
        if not datasets:
            return jsonify({'error': 'No valid datasets found'}), 404
        
        # Create plot data based on mode
        if plot_mode == 'stacked':
            offset_percent = params.get('offset_percent', 20)
            plot_data = create_stacked_plot_data(datasets, offset_percent)
            result = {
                'success': True,
                'mode': 'stacked',
                'data': plot_data
            }
        
        elif plot_mode == 'overlay':
            plot_data = create_overlay_plot_data(datasets)
            result = {
                'success': True,
                'mode': 'overlay',
                'data': plot_data
            }
        
        elif plot_mode == 'difference':
            plot_result = create_difference_plot_data(datasets)
            if 'error' in plot_result:
                return jsonify(plot_result), 400
            result = {
                'success': True,
                'mode': 'difference',
                **plot_result
            }
        
        else:
            return jsonify({'error': f'Unknown plot mode: {plot_mode}'}), 400
        
        return jsonify(result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/crosshair-values', methods=['POST'])
def get_crosshair_values():
    """Get intensity values at a specific 2θ position for all selected datasets"""
    try:
        data = request.json
        file_ids = data.get('file_ids', [])
        theta_position = data.get('theta_position')
        
        if theta_position is None:
            return jsonify({'error': 'No theta position provided'}), 400
        
        # Gather datasets
        datasets = []
        for file_id in file_ids:
            if file_id in data_store['asc_files']:
                file_data = data_store['asc_files'][file_id]
                datasets.append({
                    'two_theta': file_data['two_theta'],
                    'intensity': file_data['intensity'],
                    'filename': file_data['filename']
                })
        
        crosshair_data = find_vertical_crosshair_values(datasets, theta_position)
        
        return jsonify({
            'success': True,
            'theta_position': theta_position,
            'values': crosshair_data
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500



# Import export module
from modules.export_manager import generate_high_quality_export

@app.route('/api/export-plot', methods=['POST'])
def export_plot():
    """Generate high-quality plot export"""
    try:
        data = None
        if request.is_json:
            data = request.json
        elif 'json_data' in request.form:
            import json
            data = json.loads(request.form['json_data'])
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400

        # Get plot data (two_theta, intensity)
        plot_data = data.get('plotData', {})
        
        if not plot_data.get('two_theta'):
             return jsonify({'error': 'No data available to plot'}), 400

        # Generate Image
        img_bytes = generate_high_quality_export(plot_data, data.get('options', {}))
        
        # Determine filename
        sample_name = data.get('options', {}).get('sampleInfo', {}).get('sampleName', 'plot')
        # Sanitize filename
        import re
        clean_name = re.sub(r'[^a-zA-Z0-9\-_]', '_', sample_name)
        filename = f"{clean_name}_high_res.png"
        
        return send_file(
            io.BytesIO(img_bytes),
            mimetype='image/png',
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        print(f"Export Error: {str(e)}")
        # Return error as json but with 500 status
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, port=5000)
