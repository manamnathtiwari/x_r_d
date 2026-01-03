"""
Intelligent Peak Detection Module
Automatically determines optimal parameters for XRD peak detection
"""

import numpy as np
from scipy.signal import find_peaks, peak_widths, savgol_filter
from scipy.stats import median_abs_deviation


def auto_detect_peaks_intelligent(two_theta, intensity, sensitivity='medium'):
    """
    Intelligently detect peaks with automatic parameter optimization
    
    Args:
        two_theta: Array of 2θ values
        intensity: Array of intensity values
        sensitivity: 'low' (fewer peaks), 'medium', 'high' (more peaks)
    
    Returns:
        Dictionary containing peaks and auto-determined parameters
    """
    
    # Normalize intensity for consistent analysis
    intensity_norm = np.array(intensity, dtype=float)
    
    # Step 1: Smooth the data to reduce noise
    if len(intensity_norm) > 11:
        smooth_intensity = savgol_filter(intensity_norm, window_length=11, polyorder=2)
    else:
        smooth_intensity = intensity_norm
    
    # Step 2: Calculate noise level using MAD (Median Absolute Deviation)
    noise_level = median_abs_deviation(smooth_intensity, scale='normal')
    median_intensity = np.median(smooth_intensity)
    max_intensity = np.max(smooth_intensity)
    
    # Step 3: Determine dynamic thresholds based on data characteristics
    # Height threshold: peaks must be significantly above noise
    if sensitivity == 'low':
        height_multiplier = 3.0  # More lenient than before (was 5.0)
        prominence_factor = 0.10  # More lenient (was 0.15)
        min_intensity_pct = 10  # More lenient (was 15)
    elif sensitivity == 'high':
        height_multiplier = 1.5  # More lenient (was 2.0)
        prominence_factor = 0.02  # More lenient (was 0.03)
        min_intensity_pct = 2  # More lenient (was 3)
    else:  # medium
        height_multiplier = 2.0  # More lenient (was 3.0)
        prominence_factor = 0.05  # More lenient (was 0.08)
        min_intensity_pct = 5  # More lenient (was 8)
    
    # Calculate height threshold
    height_threshold = median_intensity + (height_multiplier * noise_level)
    
    # Ensure height is at least min_intensity_pct of max
    min_height_from_max = (min_intensity_pct / 100.0) * max_intensity
    height_threshold = max(height_threshold, min_height_from_max)
    
    # Step 4: Calculate prominence threshold
    # Prominence should be relative to the signal range
    signal_range = max_intensity - median_intensity
    prominence_threshold = prominence_factor * signal_range
    
    # Step 5: Determine minimum distance between peaks
    # Based on typical XRD peak widths (usually 0.1-0.5 degrees)
    if len(two_theta) > 1:
        theta_step = np.mean(np.diff(two_theta))
        # Minimum distance: ~0.15 degrees
        min_distance_points = max(3, int(0.15 / theta_step))
    else:
        min_distance_points = 5
    
    # Step 6: Determine minimum peak width
    # XRD peaks typically have FWHM of 0.1-0.3 degrees
    if len(two_theta) > 1:
        min_width_points = max(2, int(0.08 / theta_step))
    else:
        min_width_points = 2
    
    # Step 7: Find peaks with calculated parameters
    peaks, properties = find_peaks(
        smooth_intensity,
        height=height_threshold,
        prominence=prominence_threshold,
        distance=min_distance_points,
        width=min_width_points
    )
    
    # Step 8: Additional filtering - remove peaks that are too close to edges
    edge_margin = int(len(intensity_norm) * 0.02)  # 2% margin
    valid_peaks = []
    valid_properties = {key: [] for key in properties.keys()}
    
    for i, peak_idx in enumerate(peaks):
        if edge_margin < peak_idx < len(intensity_norm) - edge_margin:
            valid_peaks.append(peak_idx)
            for key in properties.keys():
                valid_properties[key].append(properties[key][i])
    
    peaks = np.array(valid_peaks)
    for key in valid_properties.keys():
        properties[key] = np.array(valid_properties[key])
    
    # Fallback: If no peaks found, try with more lenient parameters
    if len(peaks) == 0:
        print(f"WARNING: No peaks found with initial parameters. Trying fallback...")
        # Try again with much more lenient settings
        fallback_height = median_intensity + (0.5 * noise_level)
        fallback_prominence = 0.01 * signal_range
        
        peaks, properties = find_peaks(
            smooth_intensity,
            height=fallback_height,
            prominence=fallback_prominence,
            distance=max(2, min_distance_points // 2)
        )
        
        # Filter edges again
        valid_peaks = []
        valid_properties = {key: [] for key in properties.keys()}
        
        for i, peak_idx in enumerate(peaks):
            if edge_margin < peak_idx < len(intensity_norm) - edge_margin:
                valid_peaks.append(peak_idx)
                for key in properties.keys():
                    valid_properties[key].append(properties[key][i])
        
        peaks = np.array(valid_peaks)
        for key in valid_properties.keys():
            properties[key] = np.array(valid_properties[key])
        
        print(f"Fallback found {len(peaks)} peaks")
    
    # Step 9: Calculate peak widths
    if len(peaks) > 0:
        widths, width_heights, left_ips, right_ips = peak_widths(
            smooth_intensity,
            peaks,
            rel_height=0.5
        )
        
        # Convert width from points to 2θ degrees
        if len(two_theta) > 1:
            theta_step = np.mean(np.diff(two_theta))
            widths_theta = widths * theta_step
        else:
            widths_theta = widths
        
        properties['widths'] = widths
        properties['widths_theta'] = widths_theta
        properties['width_heights'] = width_heights
        properties['left_ips'] = left_ips
        properties['right_ips'] = right_ips
    
    # Step 10: Extract peak positions and intensities (use ORIGINAL intensity)
    two_theta_peaks = np.array(two_theta)[peaks]
    intensity_peaks = np.array(intensity)[peaks]  # Original, not smoothed
    
    # Step 11: Quality score for each peak
    quality_scores = []
    if len(peaks) > 0:
        for i, peak_idx in enumerate(peaks):
            # Quality based on:
            # 1. Height relative to max
            # 2. Prominence
            # 3. Width (not too narrow, not too wide)
            
            height_score = intensity_peaks[i] / max_intensity
            prominence_score = properties['prominences'][i] / signal_range
            
            # Ideal width is around 0.15-0.25 degrees
            if 'widths_theta' in properties and len(properties['widths_theta']) > i:
                width = properties['widths_theta'][i]
                if 0.1 <= width <= 0.4:
                    width_score = 1.0
                elif width < 0.1:
                    width_score = width / 0.1
                else:
                    width_score = 0.4 / width
            else:
                width_score = 0.5
            
            quality = (height_score * 0.5 + prominence_score * 0.3 + width_score * 0.2)
            quality_scores.append(quality)
    
    # Step 12: Sort peaks by quality and limit if too many
    if len(peaks) > 50:  # Reasonable maximum for XRD
        # Keep only top 50 peaks by quality
        quality_indices = np.argsort(quality_scores)[::-1][:50]
        quality_indices = np.sort(quality_indices)  # Re-sort by position
        
        peaks = peaks[quality_indices]
        two_theta_peaks = two_theta_peaks[quality_indices]
        intensity_peaks = intensity_peaks[quality_indices]
        quality_scores = [quality_scores[i] for i in quality_indices]
        
        for key in properties.keys():
            if len(properties[key]) > 0:
                properties[key] = properties[key][quality_indices]
    
    # Prepare result
    result = {
        'peaks': peaks.tolist(),
        'two_theta_peaks': two_theta_peaks.tolist(),
        'intensity_peaks': intensity_peaks.tolist(),
        'quality_scores': quality_scores,
        'properties': {
            'peak_heights': properties.get('peak_heights', []).tolist() if 'peak_heights' in properties else [],
            'prominences': properties.get('prominences', []).tolist() if 'prominences' in properties else [],
            'widths': properties.get('widths', []).tolist() if 'widths' in properties else [],
            'widths_theta': properties.get('widths_theta', []).tolist() if 'widths_theta' in properties else [],
        },
        'count': len(peaks),
        'auto_params': {
            'height_threshold': float(height_threshold),
            'prominence_threshold': float(prominence_threshold),
            'min_distance_points': int(min_distance_points),
            'min_width_points': int(min_width_points),
            'noise_level': float(noise_level),
            'sensitivity': sensitivity
        },
        'data_stats': {
            'max_intensity': float(max_intensity),
            'median_intensity': float(median_intensity),
            'noise_level': float(noise_level),
            'signal_to_noise': float((max_intensity - median_intensity) / noise_level) if noise_level > 0 else 0
        }
    }
    
    return result


def suggest_sensitivity_level(intensity):
    """
    Suggest appropriate sensitivity level based on data characteristics
    
    Args:
        intensity: Array of intensity values
    
    Returns:
        Suggested sensitivity: 'low', 'medium', or 'high'
    """
    intensity_norm = np.array(intensity, dtype=float)
    
    # Calculate signal characteristics
    noise_level = median_abs_deviation(intensity_norm, scale='normal')
    median_intensity = np.median(intensity_norm)
    max_intensity = np.max(intensity_norm)
    
    signal_to_noise = (max_intensity - median_intensity) / noise_level if noise_level > 0 else 0
    
    # High SNR: use low sensitivity (fewer, more significant peaks)
    # Low SNR: use high sensitivity (more peaks to capture weak signals)
    if signal_to_noise > 50:
        return 'low'
    elif signal_to_noise > 20:
        return 'medium'
    else:
        return 'high'
