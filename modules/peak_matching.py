"""
Multi-Dataset Peak Matching Module
Intelligently matches peaks across multiple XRD datasets
"""

import numpy as np
from modules.peak_detection import detect_peaks_advanced, filter_peaks_by_intensity
from modules.auto_peak_detection import auto_detect_peaks_intelligent


def match_peaks_across_datasets(datasets_peaks, tolerance=0.1):
    """
    Match peaks across multiple datasets
    
    Args:
        datasets_peaks: List of dicts, each containing:
            - 'file_id': File identifier
            - 'filename': Filename
            - 'peaks': Peak data from detect_peaks_advanced
        tolerance: 2θ tolerance for matching (default: 0.1°)
    
    Returns:
        Dictionary containing:
            - 'matched_peaks': List of matched peak groups
            - 'unique_peaks': Peaks unique to each dataset
            - 'statistics': Matching statistics
    """
    
    if len(datasets_peaks) < 2:
        return {
            'matched_peaks': [],
            'unique_peaks': datasets_peaks,
            'statistics': {
                'total_datasets': len(datasets_peaks),
                'common_peaks': 0,
                'unique_peaks': sum(d['peaks']['count'] for d in datasets_peaks)
            }
        }
    
    # Extract all peaks with their source information
    all_peaks = []
    for dataset in datasets_peaks:
        file_id = dataset['file_id']
        filename = dataset['filename']
        peaks = dataset['peaks']
        
        for i in range(peaks['count']):
            all_peaks.append({
                'file_id': file_id,
                'filename': filename,
                'two_theta': peaks['two_theta_peaks'][i],
                'intensity': peaks['intensity_peaks'][i],
                'peak_index': i
            })
    
    # Sort by 2θ
    all_peaks.sort(key=lambda x: x['two_theta'])
    
    # Group peaks within tolerance
    matched_groups = []
    used_indices = set()
    
    for i, peak in enumerate(all_peaks):
        if i in used_indices:
            continue
        
        # Start a new group
        group = {
            'peaks': [peak],
            'file_ids': {peak['file_id']},
            'filenames': [peak['filename']],
            'two_theta_range': [peak['two_theta'], peak['two_theta']],
            'avg_two_theta': peak['two_theta'],
            'intensities': {peak['file_id']: peak['intensity']}
        }
        used_indices.add(i)
        
        # Find all peaks within tolerance
        for j in range(i + 1, len(all_peaks)):
            if j in used_indices:
                continue
            
            other_peak = all_peaks[j]
            
            # Check if within tolerance
            if abs(other_peak['two_theta'] - peak['two_theta']) <= tolerance:
                # Check if from different dataset (avoid duplicates from same file)
                if other_peak['file_id'] not in group['file_ids']:
                    group['peaks'].append(other_peak)
                    group['file_ids'].add(other_peak['file_id'])
                    group['filenames'].append(other_peak['filename'])
                    group['two_theta_range'][1] = other_peak['two_theta']
                    group['intensities'][other_peak['file_id']] = other_peak['intensity']
                    used_indices.add(j)
            elif other_peak['two_theta'] - peak['two_theta'] > tolerance:
                # Beyond tolerance, stop searching
                break
        
        # Calculate average 2θ
        group['avg_two_theta'] = np.mean([p['two_theta'] for p in group['peaks']])
        group['dataset_count'] = len(group['file_ids'])
        
        matched_groups.append(group)
    
    # Separate into common peaks (in multiple datasets) and unique peaks
    common_peaks = [g for g in matched_groups if g['dataset_count'] > 1]
    unique_peaks_by_dataset = {}
    
    for group in matched_groups:
        if group['dataset_count'] == 1:
            file_id = list(group['file_ids'])[0]
            if file_id not in unique_peaks_by_dataset:
                unique_peaks_by_dataset[file_id] = []
            unique_peaks_by_dataset[file_id].append(group)
    
    # Sort common peaks by number of datasets (most common first)
    common_peaks.sort(key=lambda x: (-x['dataset_count'], x['avg_two_theta']))
    
    # Calculate statistics
    total_peaks = len(matched_groups)
    common_count = len(common_peaks)
    unique_count = total_peaks - common_count
    
    # Calculate match percentage for each dataset pair
    match_matrix = calculate_match_matrix(datasets_peaks, common_peaks)
    
    # Convert sets to lists for JSON serialization
    for group in matched_groups:
        if 'file_ids' in group and isinstance(group['file_ids'], set):
            group['file_ids'] = list(group['file_ids'])
    
    for group in common_peaks:
        if 'file_ids' in group and isinstance(group['file_ids'], set):
            group['file_ids'] = list(group['file_ids'])
    
    for peaks_list in unique_peaks_by_dataset.values():
        for group in peaks_list:
            if 'file_ids' in group and isinstance(group['file_ids'], set):
                group['file_ids'] = list(group['file_ids'])
    
    return {
        'matched_peaks': common_peaks,
        'unique_peaks': unique_peaks_by_dataset,
        'all_groups': matched_groups,
        'statistics': {
            'total_datasets': len(datasets_peaks),
            'total_peak_groups': total_peaks,
            'common_peaks': common_count,
            'unique_peaks': unique_count,
            'match_matrix': match_matrix
        }
    }


def calculate_match_matrix(datasets_peaks, common_peaks):
    """
    Calculate pairwise matching percentages between datasets
    
    Args:
        datasets_peaks: List of dataset peak data
        common_peaks: List of common peak groups
    
    Returns:
        Dictionary with pairwise match percentages
    """
    matrix = {}
    
    for i, dataset1 in enumerate(datasets_peaks):
        for j, dataset2 in enumerate(datasets_peaks):
            if i >= j:
                continue
            
            file_id1 = dataset1['file_id']
            file_id2 = dataset2['file_id']
            
            # Count peaks in common
            common_count = sum(
                1 for peak in common_peaks
                if file_id1 in peak['file_ids'] and file_id2 in peak['file_ids']
            )
            
            # Total peaks in each dataset
            total1 = dataset1['peaks']['count']
            total2 = dataset2['peaks']['count']
            
            # Calculate match percentage (Jaccard similarity)
            if total1 + total2 > 0:
                match_pct = (2 * common_count) / (total1 + total2) * 100
            else:
                match_pct = 0
            
            key = f"{dataset1['filename']} vs {dataset2['filename']}"
            matrix[key] = {
                'common_peaks': common_count,
                'total_peaks_1': total1,
                'total_peaks_2': total2,
                'match_percentage': round(match_pct, 1)
            }
    
    return matrix


def detect_peaks_for_multiple_datasets(file_ids, data_store, params, auto_mode=False):
    """
    Detect peaks for multiple datasets
    
    Args:
        file_ids: List of file IDs
        data_store: Application data store
        params: Peak detection parameters
        auto_mode: Use intelligent auto detection
    
    Returns:
        List of datasets with detected peaks
    """
    datasets_peaks = []
    
    for file_id in file_ids:
        if file_id not in data_store['asc_files']:
            continue
        
        file_data = data_store['asc_files'][file_id]
        two_theta = np.array(file_data['two_theta'])
        intensity = np.array(file_data['intensity'])
        
        # Auto mode: use intelligent detection
        if auto_mode:
            sensitivity = params.get('sensitivity', 'medium')
            peaks_data = auto_detect_peaks_intelligent(two_theta, intensity, sensitivity)
        else:
            # Manual mode
            peaks_data = detect_peaks_advanced(two_theta, intensity, params)
            
            # Apply intensity filter if requested
            min_intensity_percent = params.get('min_intensity_percent', 5)
            if min_intensity_percent > 0:
                peaks_data = filter_peaks_by_intensity(peaks_data, min_intensity_percent)
        
        datasets_peaks.append({
            'file_id': file_id,
            'filename': file_data['filename'],
            'peaks': peaks_data
        })
    
    return datasets_peaks


def get_peak_color_by_commonality(dataset_count, total_datasets):
    """
    Get color for peak based on how many datasets it appears in
    
    Args:
        dataset_count: Number of datasets containing this peak
        total_datasets: Total number of datasets
    
    Returns:
        Color string
    """
    if dataset_count == total_datasets:
        return '#10b981'  # Green - in all datasets
    elif dataset_count >= total_datasets * 0.75:
        return '#3b82f6'  # Blue - in most datasets
    elif dataset_count >= total_datasets * 0.5:
        return '#f59e0b'  # Orange - in half
    else:
        return '#ef4444'  # Red - in few datasets
