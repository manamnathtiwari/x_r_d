"""
Plot processing utilities
"""

import numpy as np


def smooth_moving_average(y, window=5):
    """Simple moving-average smoothing."""
    y = np.asarray(y, dtype=float)
    if window < 2:
        return y
    kernel = np.ones(window) / window
    ys = np.convolve(y, kernel, mode="same")
    return ys


def normalize_intensity(y, method='max'):
    """
    Normalize intensity data
    
    Parameters:
    -----------
    y : array
        Intensity data
    method : str
        'max' - normalize to maximum value (0-100)
        'minmax' - normalize to 0-1 range
        'zscore' - z-score normalization
    """
    y = np.asarray(y, dtype=float)
    
    if method == 'max':
        max_val = y.max()
        if max_val > 0:
            return y / max_val * 100.0
        return y
    
    elif method == 'minmax':
        min_val = y.min()
        max_val = y.max()
        if max_val > min_val:
            return (y - min_val) / (max_val - min_val)
        return y
    
    elif method == 'zscore':
        mean = y.mean()
        std = y.std()
        if std > 0:
            return (y - mean) / std
        return y
    
    return y
