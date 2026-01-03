"""
Peak Labeling Module
Advanced peak matching, labeling, and editing functionality
"""

import numpy as np
import pandas as pd
from typing import List, Dict, Tuple, Optional


class PeakLabeler:
    """
    Handles peak detection, matching, and labeling for XRD data
    """
    
    def __init__(self, two_theta: np.ndarray, intensity: np.ndarray, auto_baseline: bool = True):
        """
        Initialize peak labeler with XRD data
        
        Args:
            two_theta: Array of 2θ values
            intensity: Array of intensity values
            auto_baseline: Whether to automatically apply ALS baseline subtraction
        """
        self.two_theta = np.array(two_theta)
        self.original_intensity = np.array(intensity)
        
        # Automatically apply baseline subtraction if requested
        if auto_baseline:
            from .baseline_subtraction import als_baseline_subtraction
            baseline = als_baseline_subtraction(self.original_intensity, lam=1e6, p=0.001, niter=10)
            self.intensity = self.original_intensity - baseline
            self.intensity[self.intensity < 0] = 0  # Remove negative values
            self.baseline_applied = True
        else:
            self.intensity = np.array(intensity)
            self.baseline_applied = False
        
        self.detected_peaks = []
        self.matched_peaks = []
        self.manual_peaks = []
        
    def detect_peaks(self, 
                     prominence: float = 5.0,
                     min_distance: int = 5,
                     height_threshold: float = 10.0) -> List[Dict]:
        """
        Automatically detect peaks in XRD data
        
        Args:
            prominence: Minimum prominence of peaks
            min_distance: Minimum distance between peaks (in data points)
            height_threshold: Minimum height threshold
            
        Returns:
            List of detected peaks with positions and intensities
        """
        from scipy.signal import find_peaks
        
        # Find peaks using scipy
        peaks, properties = find_peaks(
            self.intensity,
            prominence=prominence,
            distance=min_distance,
            height=height_threshold
        )
        
        # Store detected peaks
        self.detected_peaks = []
        for idx in peaks:
            self.detected_peaks.append({
                'index': int(idx),
                'position': float(self.two_theta[idx]),
                'intensity': float(self.intensity[idx]),
                'prominence': float(properties['prominences'][list(peaks).index(idx)]),
                'type': 'auto'
            })
        
        return self.detected_peaks
    
    def smart_detect_peaks(self) -> List[Dict]:
        """
        Intelligently detect peaks with automatically determined parameters
        Uses data characteristics to set optimal detection parameters
        
        Returns:
            List of detected peaks with positions and intensities
        """
        from scipy.signal import find_peaks
        
        # Calculate data statistics for smart parameter selection
        intensity_std = np.std(self.intensity)
        intensity_mean = np.mean(self.intensity)
        intensity_max = np.max(self.intensity)
        
        # Determine prominence based on data characteristics
        # Use 10% of max intensity or 3x standard deviation, whichever is larger
        prominence = max(intensity_max * 0.1, 3 * intensity_std)
        
        # Determine height threshold
        # Use mean + 2*std to filter out noise
        height_threshold = intensity_mean + 2 * intensity_std
        
        # Determine minimum distance between peaks
        # Estimate based on data density (roughly 0.3 degrees in 2θ)
        theta_range = self.two_theta[-1] - self.two_theta[0]
        points_per_degree = len(self.two_theta) / theta_range
        min_distance = int(0.3 * points_per_degree)  # 0.3 degrees minimum
        
        print(f"Smart detection parameters:")
        print(f"  Prominence: {prominence:.2f}")
        print(f"  Height threshold: {height_threshold:.2f}")
        print(f"  Min distance: {min_distance} points")
        
        # Find peaks using calculated parameters
        peaks, properties = find_peaks(
            self.intensity,
            prominence=prominence,
            distance=min_distance,
            height=height_threshold
        )
        
        # Store detected peaks
        self.detected_peaks = []
        for idx in peaks:
            self.detected_peaks.append({
                'index': int(idx),
                'position': float(self.two_theta[idx]),
                'intensity': float(self.intensity[idx]),
                'prominence': float(properties['prominences'][list(peaks).index(idx)]),
                'type': 'auto',
                'visible': True,
                'editable': True
            })
        
        print(f"Detected {len(self.detected_peaks)} peaks automatically")
        
        return self.detected_peaks
    
    def match_rtf_peaks(self,
                        rtf_peaks: pd.DataFrame,
                        intensity_threshold: float = 8.0,
                        group_tolerance: float = 0.3,
                        search_range: float = 0.5) -> List[Dict]:
        """
        Match RTF reference peaks to detected peaks in XRD data
        
        Args:
            rtf_peaks: DataFrame with RTF peak data
            intensity_threshold: Minimum intensity % to consider
            group_tolerance: Tolerance for grouping nearby peaks
            search_range: Search range around reference position
            
        Returns:
            List of matched peaks with labels
        """
        # Filter by intensity threshold
        filtered_peaks = rtf_peaks[rtf_peaks['I_percent'] >= intensity_threshold].copy()
        
        # Group peaks by proximity
        groups = self._group_peaks(filtered_peaks, group_tolerance)
        
        # Match each group to actual XRD data
        self.matched_peaks = []
        
        for group in groups:
            ref_position = group['position']
            
            # Find local maximum near reference position
            mask = (self.two_theta >= ref_position - search_range) & \
                   (self.two_theta <= ref_position + search_range)
            
            if mask.any():
                local_theta = self.two_theta[mask]
                local_intensity = self.intensity[mask]
                
                if len(local_intensity) > 0:
                    max_idx = np.argmax(local_intensity)
                    actual_position = local_theta[max_idx]
                    actual_intensity = local_intensity[max_idx]
                    
                    # Calculate offset from reference
                    offset = actual_position - ref_position
                    
                    self.matched_peaks.append({
                        'position': float(actual_position),
                        'intensity': float(actual_intensity),
                        'labels': group['labels'],
                        'reference_position': float(ref_position),
                        'offset': float(offset),
                        'hkl_indices': group['hkl_indices'],
                        'type': 'matched',
                        'visible': True,
                        'editable': True
                    })
        
        return self.matched_peaks
    
    def add_manual_peak(self, 
                       position: float,
                       label: str,
                       intensity: Optional[float] = None) -> Dict:
        """
        Manually add a peak label at specified position
        
        Args:
            position: 2θ position
            label: Peak label text
            intensity: Optional intensity value (auto-detected if None)
            
        Returns:
            Created peak dict
        """
        # Find intensity at position if not provided
        if intensity is None:
            idx = np.argmin(np.abs(self.two_theta - position))
            intensity = float(self.intensity[idx])
            position = float(self.two_theta[idx])
        
        manual_peak = {
            'position': position,
            'intensity': intensity,
            'labels': [label],
            'type': 'manual',
            'visible': True,
            'editable': True
        }
        
        self.manual_peaks.append(manual_peak)
        return manual_peak
    
    def remove_peak(self, peak_index: int, peak_type: str = 'matched'):
        """
        Remove a peak from the list
        
        Args:
            peak_index: Index of peak to remove
            peak_type: Type of peak ('matched', 'manual', 'auto')
        """
        if peak_type == 'matched' and peak_index < len(self.matched_peaks):
            self.matched_peaks.pop(peak_index)
        elif peak_type == 'manual' and peak_index < len(self.manual_peaks):
            self.manual_peaks.pop(peak_index)
        elif peak_type == 'auto' and peak_index < len(self.detected_peaks):
            self.detected_peaks.pop(peak_index)
    
    def update_peak_position(self, 
                            peak_index: int,
                            new_position: float,
                            peak_type: str = 'matched'):
        """
        Update peak position (for manual adjustment)
        
        Args:
            peak_index: Index of peak to update
            new_position: New 2θ position
            peak_type: Type of peak
        """
        # Find new intensity at new position
        idx = np.argmin(np.abs(self.two_theta - new_position))
        new_intensity = float(self.intensity[idx])
        actual_position = float(self.two_theta[idx])
        
        if peak_type == 'matched' and peak_index < len(self.matched_peaks):
            self.matched_peaks[peak_index]['position'] = actual_position
            self.matched_peaks[peak_index]['intensity'] = new_intensity
        elif peak_type == 'manual' and peak_index < len(self.manual_peaks):
            self.manual_peaks[peak_index]['position'] = actual_position
            self.manual_peaks[peak_index]['intensity'] = new_intensity
    
    def update_peak_label(self,
                         peak_index: int,
                         new_labels: List[str],
                         peak_type: str = 'matched'):
        """
        Update peak labels
        
        Args:
            peak_index: Index of peak to update
            new_labels: New list of labels
            peak_type: Type of peak
        """
        if peak_type == 'matched' and peak_index < len(self.matched_peaks):
            self.matched_peaks[peak_index]['labels'] = new_labels
        elif peak_type == 'manual' and peak_index < len(self.manual_peaks):
            self.manual_peaks[peak_index]['labels'] = new_labels
    
    def toggle_peak_visibility(self, peak_index: int, peak_type: str = 'matched'):
        """
        Toggle peak visibility
        
        Args:
            peak_index: Index of peak
            peak_type: Type of peak
        """
        if peak_type == 'matched' and peak_index < len(self.matched_peaks):
            current = self.matched_peaks[peak_index].get('visible', True)
            self.matched_peaks[peak_index]['visible'] = not current
        elif peak_type == 'manual' and peak_index < len(self.manual_peaks):
            current = self.manual_peaks[peak_index].get('visible', True)
            self.manual_peaks[peak_index]['visible'] = not current
    
    def get_all_peaks(self) -> List[Dict]:
        """
        Get all peaks (matched + manual) sorted by position
        
        Returns:
            Combined list of all peaks
        """
        all_peaks = self.matched_peaks + self.manual_peaks
        all_peaks.sort(key=lambda x: x['position'])
        return all_peaks
    
    def export_peak_list(self) -> pd.DataFrame:
        """
        Export peak list as DataFrame
        
        Returns:
            DataFrame with peak information
        """
        all_peaks = self.get_all_peaks()
        
        data = []
        for peak in all_peaks:
            labels_str = ', '.join(peak['labels']) if isinstance(peak['labels'], list) else peak['labels']
            data.append({
                'Position_2theta': peak['position'],
                'Intensity': peak['intensity'],
                'Labels': labels_str,
                'Type': peak.get('type', 'unknown'),
                'Visible': peak.get('visible', True)
            })
        
        return pd.DataFrame(data)
    
    def _group_peaks(self, peaks_df: pd.DataFrame, tolerance: float) -> List[Dict]:
        """
        Group peaks by proximity
        
        Args:
            peaks_df: DataFrame with peak data
            tolerance: Grouping tolerance in degrees
            
        Returns:
            List of grouped peaks
        """
        if peaks_df is None or len(peaks_df) == 0:
            return []
        
        df = peaks_df.sort_values("TwoTheta_deg").reset_index(drop=True)
        
        groups = []
        current_group = {
            "labels": [],
            "positions": [],
            "hkl_indices": [],
            "max_intensity": 0
        }
        
        for _, row in df.iterrows():
            tt = row["TwoTheta_deg"]
            hkl = f"({int(row['h'])}{int(row['k'])}{int(row['l'])})"
            hkl_tuple = (int(row['h']), int(row['k']), int(row['l']))
            intensity = row["I_percent"]
            
            if len(current_group["positions"]) == 0:
                current_group["labels"].append(hkl)
                current_group["positions"].append(tt)
                current_group["hkl_indices"].append(hkl_tuple)
                current_group["max_intensity"] = intensity
            else:
                group_center = np.mean(current_group["positions"])
                if abs(tt - group_center) <= tolerance:
                    current_group["labels"].append(hkl)
                    current_group["positions"].append(tt)
                    current_group["hkl_indices"].append(hkl_tuple)
                    if intensity > current_group["max_intensity"]:
                        current_group["max_intensity"] = intensity
                else:
                    if len(current_group["labels"]) > 0:
                        groups.append({
                            "position": np.mean(current_group["positions"]),
                            "labels": current_group["labels"].copy(),
                            "hkl_indices": current_group["hkl_indices"].copy(),
                            "intensity": current_group["max_intensity"]
                        })
                    current_group = {
                        "labels": [hkl],
                        "positions": [tt],
                        "hkl_indices": [hkl_tuple],
                        "max_intensity": intensity
                    }
        
        if len(current_group["labels"]) > 0:
            groups.append({
                "position": np.mean(current_group["positions"]),
                "labels": current_group["labels"].copy(),
                "hkl_indices": current_group["hkl_indices"].copy(),
                "intensity": current_group["max_intensity"]
            })
        
        return groups
