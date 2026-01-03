"""
Plot Comparison and Multi-Plot Visualization Module
Handles stacked, overlay, and difference plots for XRD data
"""

import numpy as np
from scipy.interpolate import interp1d


def create_stacked_plot_data(datasets, offset_percent=20):
    """
    Create stacked plot with vertical offsets
    
    Args:
        datasets: List of dicts with 'two_theta', 'intensity', 'filename'
        offset_percent: Vertical offset as % of max intensity (default: 20%)
    
    Returns:
        List of datasets with offset intensities and metadata
    """
    if not datasets:
        return []
    
    # Find global max intensity for consistent scaling
    global_max = max(max(d['intensity']) for d in datasets)
    offset_value = (offset_percent / 100.0) * global_max
    
    stacked_data = []
    
    for i, dataset in enumerate(datasets):
        # Calculate offset for this trace
        vertical_offset = i * offset_value
        
        # Apply offset
        offset_intensity = [val + vertical_offset for val in dataset['intensity']]
        
        stacked_data.append({
            'two_theta': dataset['two_theta'],
            'intensity': offset_intensity,
            'original_intensity': dataset['intensity'],
            'filename': dataset.get('filename', f'Dataset {i+1}'),
            'offset': vertical_offset,
            'index': i,
            'color': get_plot_color(i)
        })
    
    return stacked_data


def create_overlay_plot_data(datasets):
    """
    Create overlay plot (all on same axes, no offset)
    
    Args:
        datasets: List of dicts with 'two_theta', 'intensity', 'filename'
    
    Returns:
        List of datasets with color assignments
    """
    overlay_data = []
    
    for i, dataset in enumerate(datasets):
        overlay_data.append({
            'two_theta': dataset['two_theta'],
            'intensity': dataset['intensity'],
            'filename': dataset.get('filename', f'Dataset {i+1}'),
            'index': i,
            'color': get_plot_color(i)
        })
    
    return overlay_data


def create_difference_plot_data(datasets):
    """
    Create difference/subtract plot showing pattern differences
    
    Args:
        datasets: List of dicts with 'two_theta', 'intensity', 'filename'
                  First dataset is used as reference
    
    Returns:
        Dictionary with difference data and metadata
    """
    if len(datasets) < 2:
        return {
            'error': 'Need at least 2 datasets for difference plot',
            'data': []
        }
    
    # Use first dataset as reference
    reference = datasets[0]
    ref_theta = np.array(reference['two_theta'])
    ref_intensity = np.array(reference['intensity'])
    
    # Find common 2θ range
    min_theta = ref_theta.min()
    max_theta = ref_theta.max()
    
    for dataset in datasets[1:]:
        theta = np.array(dataset['two_theta'])
        min_theta = max(min_theta, theta.min())
        max_theta = min(max_theta, theta.max())
    
    # Create common grid
    common_theta = np.linspace(min_theta, max_theta, 1000)
    
    # Interpolate reference onto common grid
    ref_interp = interp1d(ref_theta, ref_intensity, kind='linear', 
                          bounds_error=False, fill_value=0)
    ref_common = ref_interp(common_theta)
    
    # Calculate differences
    difference_data = []
    
    # Add reference (difference = 0)
    difference_data.append({
        'two_theta': common_theta.tolist(),
        'intensity': [0] * len(common_theta),
        'filename': f"{reference.get('filename', 'Reference')} (Ref)",
        'index': 0,
        'color': get_plot_color(0),
        'is_reference': True
    })
    
    # Calculate differences for other datasets
    for i, dataset in enumerate(datasets[1:], start=1):
        theta = np.array(dataset['two_theta'])
        intensity = np.array(dataset['intensity'])
        
        # Interpolate onto common grid
        interp_func = interp1d(theta, intensity, kind='linear',
                               bounds_error=False, fill_value=0)
        intensity_common = interp_func(common_theta)
        
        # Calculate difference
        diff = intensity_common - ref_common
        
        difference_data.append({
            'two_theta': common_theta.tolist(),
            'intensity': diff.tolist(),
            'original_intensity': intensity.tolist(),
            'original_two_theta': theta.tolist(),
            'filename': f"{dataset.get('filename', f'Dataset {i}')} - Ref",
            'index': i,
            'color': get_plot_color(i),
            'is_reference': False,
            'rms_difference': float(np.sqrt(np.mean(diff**2))),
            'max_difference': float(np.max(np.abs(diff)))
        })
    
    return {
        'data': difference_data,
        'common_theta_range': [float(min_theta), float(max_theta)],
        'reference': reference.get('filename', 'Dataset 1')
    }


def get_plot_color(index):
    """
    Get color for plot trace based on index
    
    Args:
        index: Trace index
    
    Returns:
        Color string (hex or name)
    """
    colors = [
        '#0000FF',  # Blue
        '#FF0000',  # Red
        '#00AA00',  # Green
        '#FF8800',  # Orange
        '#AA00AA',  # Purple
        '#00AAAA',  # Cyan
        '#AA5500',  # Brown
        '#FF00FF',  # Magenta
        '#808080',  # Gray
        '#000000',  # Black
    ]
    
    return colors[index % len(colors)]


def calculate_pattern_similarity(dataset1, dataset2, method='correlation'):
    """
    Calculate similarity between two XRD patterns
    
    Args:
        dataset1, dataset2: Dicts with 'two_theta' and 'intensity'
        method: 'correlation' or 'rms' (default: 'correlation')
    
    Returns:
        Similarity score (0-1 for correlation, lower is better for RMS)
    """
    # Find common range
    theta1 = np.array(dataset1['two_theta'])
    theta2 = np.array(dataset2['two_theta'])
    
    min_theta = max(theta1.min(), theta2.min())
    max_theta = min(theta1.max(), theta2.max())
    
    # Create common grid
    common_theta = np.linspace(min_theta, max_theta, 500)
    
    # Interpolate both datasets
    interp1 = interp1d(theta1, dataset1['intensity'], kind='linear',
                       bounds_error=False, fill_value=0)
    interp2 = interp1d(theta2, dataset2['intensity'], kind='linear',
                       bounds_error=False, fill_value=0)
    
    intensity1 = interp1(common_theta)
    intensity2 = interp2(common_theta)
    
    if method == 'correlation':
        # Pearson correlation coefficient
        correlation = np.corrcoef(intensity1, intensity2)[0, 1]
        return float(correlation)
    
    elif method == 'rms':
        # Root mean square difference
        rms = np.sqrt(np.mean((intensity1 - intensity2)**2))
        return float(rms)
    
    else:
        raise ValueError(f"Unknown method: {method}")


def find_vertical_crosshair_values(datasets, theta_position):
    """
    Find intensity values at a specific 2θ position for all datasets
    Used for vertical crosshair comparison
    
    Args:
        datasets: List of dicts with 'two_theta' and 'intensity'
        theta_position: 2θ value to query
    
    Returns:
        List of dicts with filename and intensity at that position
    """
    crosshair_data = []
    
    for i, dataset in enumerate(datasets):
        theta = np.array(dataset['two_theta'])
        intensity = np.array(dataset['intensity'])
        
        # Find closest point
        idx = np.argmin(np.abs(theta - theta_position))
        
        crosshair_data.append({
            'filename': dataset.get('filename', f'Dataset {i+1}'),
            'two_theta': float(theta[idx]),
            'intensity': float(intensity[idx]),
            'index': i,
            'color': get_plot_color(i)
        })
    
    return crosshair_data
