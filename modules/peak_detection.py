"""
Advanced Peak Detection Module for XRD Analysis
Provides sophisticated peak finding with customizable parameters
"""

import numpy as np
from scipy.signal import find_peaks, peak_widths, savgol_filter
from scipy.ndimage import gaussian_filter1d


def detect_peaks_advanced(two_theta, intensity, params=None):
    """
    Detect peaks in XRD data with advanced controls
    
    Args:
        two_theta: Array of 2θ values
        intensity: Array of intensity values
        params: Dictionary of detection parameters
            - height: Minimum peak height (default: auto from noise)
            - prominence: Minimum peak prominence (default: 5% of max)
            - distance: Minimum distance between peaks in points (default: 5)
            - width: Minimum peak width in points (default: 2)
            - rel_height: Relative height for width calculation (default: 0.5)
            - smooth: Apply smoothing before detection (default: True)
            - smooth_window: Smoothing window size (default: 5)
    
    Returns:
        Dictionary containing:
            - peaks: Array of peak indices
            - two_theta_peaks: 2θ values at peaks
            - intensity_peaks: Intensity values at peaks
            - properties: Peak properties (widths, prominences, etc.)
    """
    
    if params is None:
        params = {}
    
    # Get parameters with defaults
    smooth = params.get('smooth', True)
    smooth_window = params.get('smooth_window', 5)
    
    # Prepare intensity data
    intensity_work = np.array(intensity, dtype=float)
    
    # Apply smoothing if requested
    if smooth and len(intensity_work) > smooth_window:
        # Use Savitzky-Golay filter for better peak preservation
        if smooth_window % 2 == 0:
            smooth_window += 1  # Must be odd
        intensity_work = savgol_filter(intensity_work, smooth_window, 2)
    
    # Calculate automatic thresholds if not provided
    max_intensity = np.max(intensity_work)
    noise_level = np.percentile(intensity_work, 10)
    
    height = params.get('height', noise_level + 0.05 * (max_intensity - noise_level))
    prominence = params.get('prominence', 0.05 * max_intensity)
    distance = params.get('distance', 5)
    width = params.get('width', 2)
    rel_height = params.get('rel_height', 0.5)
    
    # Find peaks
    peaks, properties = find_peaks(
        intensity_work,
        height=height,
        prominence=prominence,
        distance=distance,
        width=width
    )
    
    # Calculate additional properties
    if len(peaks) > 0:
        # Get peak widths
        widths, width_heights, left_ips, right_ips = peak_widths(
            intensity_work,
            peaks,
            rel_height=rel_height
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
    
    # Extract peak positions and intensities (use ORIGINAL intensity, not smoothed)
    two_theta_peaks = np.array(two_theta)[peaks]
    intensity_peaks = np.array(intensity)[peaks]  # Original intensity
    
    return {
        'peaks': peaks,
        'two_theta_peaks': two_theta_peaks.tolist(),
        'intensity_peaks': intensity_peaks.tolist(),
        'properties': {
            'peak_heights': properties.get('peak_heights', []).tolist() if 'peak_heights' in properties else [],
            'prominences': properties.get('prominences', []).tolist() if 'prominences' in properties else [],
            'widths': properties.get('widths', []).tolist() if 'widths' in properties else [],
            'widths_theta': properties.get('widths_theta', []).tolist() if 'widths_theta' in properties else [],
        },
        'count': len(peaks)
    }


def calculate_peak_areas(two_theta, intensity, peaks, properties):
    """
    Calculate integrated areas under peaks
    
    Args:
        two_theta: Array of 2θ values
        intensity: Array of intensity values
        peaks: Peak indices
        properties: Peak properties from detect_peaks_advanced
    
    Returns:
        List of peak areas
    """
    areas = []
    
    for i, peak_idx in enumerate(peaks):
        # Get peak boundaries from width calculation
        if 'left_ips' in properties and 'right_ips' in properties:
            left = int(properties['left_ips'][i])
            right = int(properties['right_ips'][i])
        else:
            # Fallback: use ±5 points around peak
            left = max(0, peak_idx - 5)
            right = min(len(intensity) - 1, peak_idx + 5)
        
        # Calculate area using trapezoidal rule
        x_segment = two_theta[left:right+1]
        y_segment = intensity[left:right+1]
        
        if len(x_segment) > 1:
            area = np.trapz(y_segment, x_segment)
        else:
            area = 0
        
        areas.append(area)
    
    return areas


def refine_peak_positions(two_theta, intensity, peaks, window=3):
    """
    Refine peak positions using parabolic interpolation
    
    Args:
        two_theta: Array of 2θ values
        intensity: Array of intensity values
        peaks: Initial peak indices
        window: Window size for interpolation (default: 3)
    
    Returns:
        Refined 2θ positions and intensities
    """
    refined_theta = []
    refined_intensity = []
    
    for peak in peaks:
        # Get window around peak
        left = max(0, peak - window)
        right = min(len(intensity) - 1, peak + window)
        
        if right - left < 2:
            # Not enough points for interpolation
            refined_theta.append(two_theta[peak])
            refined_intensity.append(intensity[peak])
            continue
        
        # Extract window
        x = two_theta[left:right+1]
        y = intensity[left:right+1]
        
        # Fit parabola: y = a*x^2 + b*x + c
        try:
            coeffs = np.polyfit(x, y, 2)
            a, b, c = coeffs
            
            # Find maximum: dy/dx = 2*a*x + b = 0
            if a < 0:  # Parabola opens downward (valid peak)
                x_max = -b / (2 * a)
                y_max = a * x_max**2 + b * x_max + c
                
                # Check if refined position is within window
                if x[0] <= x_max <= x[-1]:
                    refined_theta.append(x_max)
                    refined_intensity.append(y_max)
                else:
                    # Use original if refinement fails
                    refined_theta.append(two_theta[peak])
                    refined_intensity.append(intensity[peak])
            else:
                # Not a valid peak, use original
                refined_theta.append(two_theta[peak])
                refined_intensity.append(intensity[peak])
        except:
            # Fitting failed, use original
            refined_theta.append(two_theta[peak])
            refined_intensity.append(intensity[peak])
    
    return refined_theta, refined_intensity


def filter_peaks_by_intensity(peaks_data, min_intensity_percent=5):
    """
    Filter peaks by minimum intensity threshold
    
    Args:
        peaks_data: Dictionary from detect_peaks_advanced
        min_intensity_percent: Minimum intensity as % of maximum (default: 5%)
    
    Returns:
        Filtered peaks_data dictionary
    """
    if peaks_data['count'] == 0:
        return peaks_data
    
    intensities = np.array(peaks_data['intensity_peaks'])
    max_intensity = np.max(intensities)
    threshold = (min_intensity_percent / 100.0) * max_intensity
    
    # Filter
    mask = intensities >= threshold
    
    filtered_data = {
        'peaks': np.array(peaks_data['peaks'])[mask].tolist(),
        'two_theta_peaks': np.array(peaks_data['two_theta_peaks'])[mask].tolist(),
        'intensity_peaks': intensities[mask].tolist(),
        'properties': {},
        'count': int(np.sum(mask))
    }
    
    # Filter properties
    for key, values in peaks_data['properties'].items():
        if len(values) > 0:
            filtered_data['properties'][key] = np.array(values)[mask].tolist()
    
    return filtered_data
