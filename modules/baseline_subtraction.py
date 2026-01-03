"""
Baseline subtraction methods for XRD data
"""

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve


def als_baseline_subtraction(y, lam=1e6, p=0.001, niter=10):
    """
    Asymmetric Least Squares (ALS) baseline correction
    
    Parameters:
    -----------
    y : array
        Input signal
    lam : float
        Smoothness parameter (larger = smoother baseline)
    p : float
        Asymmetry parameter (smaller = more asymmetric)
    niter : int
        Number of iterations
    
    Returns:
    --------
    baseline : array
        Estimated baseline
    """
    y = np.asarray(y, dtype=float)
    L = len(y)
    
    # Difference matrix
    D = sparse.diags([1, -2, 1], [0, -1, -2], shape=(L, L-2))
    D = lam * D.dot(D.transpose())
    
    w = np.ones(L)
    W = sparse.spdiags(w, 0, L, L)
    
    for i in range(niter):
        W.setdiag(w)
        Z = W + D
        z = spsolve(Z, w * y)
        w = p * (y > z) + (1 - p) * (y < z)
    
    return z


def simple_background_subtract(y, window=80):
    """Simple local-minimum background subtraction."""
    y = np.asarray(y, dtype=float)
    n = len(y)
    baseline = np.zeros_like(y)
    half = max(1, window // 2)
    
    for i in range(n):
        s = max(0, i - half)
        e = min(n, i + half)
        baseline[i] = np.min(y[s:e])
    
    y_corr = y - baseline
    y_corr[y_corr < 0] = 0
    return y_corr
