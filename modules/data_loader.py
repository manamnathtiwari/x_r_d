"""
Data loading utilities for ASC and RTF files
"""

import re
import numpy as np
import pandas as pd

# Try to import striprtf, provide fallback
try:
    from striprtf.striprtf import rtf_to_text
    HAS_STRIPRTF = True
except ImportError:
    HAS_STRIPRTF = False


def load_asc_xrd(file_bytes):
    """Load 2θ–Intensity data from Rigaku ASCII file bytes."""
    try:
        content = file_bytes.decode('utf-8', errors='ignore')
    except Exception as e:
        raise ValueError(f"Error decoding ASC file: {str(e)}")
    
    lines = content.strip().split('\n')
    
    start = stop = step = None
    count = None
    intensities = []
    after_count = False
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
            
        if "=" in line and line.startswith("*") and not after_count:
            try:
                key, value_part = line.split("=", 1)
                key = key.strip()
                value_part = value_part.strip()
                
                if key == "*START":
                    start = float(value_part.split(",")[0])
                elif key == "*STOP":
                    stop = float(value_part.split(",")[0])
                elif key == "*STEP":
                    step = float(value_part.split(",")[0])
                elif key == "*COUNT":
                    try:
                        count = int(value_part.split(",")[0])
                    except ValueError:
                        count = None
                    after_count = True
            except Exception:
                continue
            continue
        
        if after_count:
            if line.startswith("*"):
                break
            parts = re.split(r"[,\s]+", line)
            for p in parts:
                if not p:
                    continue
                try:
                    intensities.append(float(p))
                except ValueError:
                    pass
    
    if start is None or stop is None:
        raise ValueError("Could not find *START/*STOP in ASC header.")
    
    if count is None:
        count = len(intensities)
    
    if step is None:
        if count > 1:
            step = (stop - start) / (count - 1)
        else:
            step = 0.01
    
    if len(intensities) < count:
        count = len(intensities)
    
    intensities = np.asarray(intensities[:count], dtype=float)
    two_theta = start + np.arange(count) * step
    
    return two_theta, intensities


def load_peaks_from_ref_rtf(file_bytes):
    """Read RTF reference file, extract peak list."""
    try:
        content = file_bytes.decode('latin-1', errors='ignore')
    except Exception:
        content = file_bytes.decode('utf-8', errors='ignore')
    
    if HAS_STRIPRTF:
        text = rtf_to_text(content)
    else:
        text = content
        text = re.sub(r'\\[a-z]+\d*\s?', '', text)
        text = re.sub(r'[{}]', '', text)
    
    text_lower = text.lower()
    
    peak_pos = text_lower.find("peak list")
    if peak_pos == -1:
        raise ValueError("Could not find 'Peak list' in RTF text.")
    
    tail = text[peak_pos:]
    struct_rel = tail.lower().find("structure")
    peak_text = tail[:struct_rel] if struct_rel != -1 else tail
    
    rows = []
    started = False
    
    for line in peak_text.splitlines():
        stripped = line.strip()
        if not stripped:
            if started:
                break
            else:
                continue
        
        if stripped.lower().startswith("no."):
            continue
        
        if re.match(r"^\d+", stripped):
            started = True
            m = re.match(
                r"^\s*(\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+"
                r"([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)",
                stripped,
            )
            if not m:
                continue
            
            no, h, k, l, d, tt, inten = m.groups()
            rows.append([
                int(no), int(h), int(k), int(l),
                float(d), float(tt), float(inten)
            ])
        elif started:
            break
    
    if not rows:
        raise ValueError("Found 'Peak list' but could not parse any peak lines.")
    
    df = pd.DataFrame(
        rows,
        columns=["No", "h", "k", "l", "d_A", "TwoTheta_deg", "I_percent"],
    )
    return df
