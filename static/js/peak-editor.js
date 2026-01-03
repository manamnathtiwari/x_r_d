// ============================================
// Peak Labeling Editor - JavaScript
// Comprehensive peak editing functionality
// ============================================

// Global state
const peakEditorState = {
    currentFileId: null,
    currentRTFId: null,
    peaks: [],
    plotData: null,
    showGrid: false,
    editingPeak: null
};

// ============================================
// Initialization
// ============================================

document.addEventListener('DOMContentLoaded', function () {
    loadAvailableFiles();
    console.log('Peak Editor initialized');
});

// Load available ASC and RTF files
async function loadAvailableFiles() {
    try {
        const response = await fetch('/api/data/list');
        const result = await response.json();

        // Populate ASC file dropdown
        const ascSelect = document.getElementById('ascFileSelect');
        ascSelect.innerHTML = '<option value="">-- Select File --</option>';
        result.asc_files.forEach(file => {
            const option = document.createElement('option');
            option.value = file.id;
            option.textContent = file.filename;
            ascSelect.appendChild(option);
        });

        // Populate RTF file dropdown
        const rtfSelect = document.getElementById('rtfFileSelect');
        rtfSelect.innerHTML = '<option value="">-- Select File --</option>';
        result.rtf_files.forEach(file => {
            const option = document.createElement('option');
            option.value = file.id;
            option.textContent = file.filename;
            rtfSelect.appendChild(option);
        });

    } catch (error) {
        showNotification('Error loading files: ' + error.message, 'error');
    }
}

// Load selected file data
async function loadFileData() {
    const fileId = document.getElementById('ascFileSelect').value;

    if (!fileId) {
        return;
    }

    peakEditorState.currentFileId = fileId;
    showLoading(true);

    try {
        const response = await fetch('/api/data/get', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_ids: [fileId],
                combine: false
            })
        });

        const result = await response.json();

        if (result.success && result.data.length > 0) {
            peakEditorState.plotData = result.data[0];
            peakEditorState.peaks = [];

            // Create initial plot
            createPeakPlot();
            updatePeakList();

            showNotification('File loaded successfully', 'success');
        }
    } catch (error) {
        showNotification('Error loading file: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Peak Detection
// ============================================

async function detectPeaksAuto() {
    if (!peakEditorState.currentFileId) {
        showNotification('Please select an ASC file first', 'warning');
        return;
    }

    const prominence = parseFloat(document.getElementById('prominence').value);
    const minDistance = parseInt(document.getElementById('minDistance').value);
    const heightThreshold = parseFloat(document.getElementById('heightThreshold').value);

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/detect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId,
                prominence: prominence,
                min_distance: minDistance,
                height_threshold: heightThreshold
            })
        });

        const result = await response.json();

        if (result.success) {
            // Add detected peaks to state
            result.peaks.forEach(peak => {
                peak.visible = true;
                peak.editable = true;
            });

            peakEditorState.peaks = result.peaks;

            updatePeakList();
            refreshPlot();

            showNotification(`Detected ${result.count} peaks`, 'success');
        } else {
            showNotification('Error detecting peaks: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Smart auto-detection with automatic baseline correction
async function smartDetectPeaks() {
    if (!peakEditorState.currentFileId) {
        showNotification('Please select an ASC file first', 'warning');
        return;
    }

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/detect/smart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId
            })
        });

        const result = await response.json();

        if (result.success) {
            // Add detected peaks to state
            result.peaks.forEach(peak => {
                peak.visible = true;
                peak.editable = true;
            });

            peakEditorState.peaks = result.peaks;

            // Reload plot data with baseline-corrected intensity (preserve peaks)
            const tempPeaks = peakEditorState.peaks; // Save peaks
            await loadFileData();
            peakEditorState.peaks = tempPeaks; // Restore peaks

            updatePeakList();
            refreshPlot();

            const message = result.baseline_applied
                ? `✨ Smart detection complete! Detected ${result.count} peaks with automatic baseline correction`
                : `Detected ${result.count} peaks`;

            showNotification(message, 'success');
        } else {
            showNotification('Error in smart detection: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// RTF Peak Matching
// ============================================

async function matchRTFPeaks() {
    const ascId = peakEditorState.currentFileId;
    const rtfId = document.getElementById('rtfFileSelect').value;

    if (!ascId || !rtfId) {
        showNotification('Please select both ASC and RTF files', 'warning');
        return;
    }

    const intensityThreshold = parseFloat(document.getElementById('intensityThreshold').value);
    const groupTolerance = parseFloat(document.getElementById('groupTolerance').value);
    const searchRange = parseFloat(document.getElementById('searchRange').value);

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/match', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                asc_id: ascId,
                rtf_id: rtfId,
                intensity_threshold: intensityThreshold,
                group_tolerance: groupTolerance,
                search_range: searchRange
            })
        });

        const result = await response.json();

        if (result.success) {
            // Add matched peaks to state
            result.peaks.forEach(peak => {
                peak.visible = true;
                peak.editable = true;
                peak.type = 'matched';
            });

            peakEditorState.peaks = result.peaks;
            peakEditorState.currentRTFId = rtfId;

            // Reload plot data with baseline-corrected intensity (preserve peaks)
            const tempPeaks = peakEditorState.peaks; // Save peaks
            await loadFileData();
            peakEditorState.peaks = tempPeaks; // Restore peaks

            updatePeakList();
            refreshPlot();

            const message = result.baseline_applied
                ? `Matched ${result.peaks.length} peaks with automatic baseline correction`
                : `Matched ${result.peaks.length} peaks`;

            showNotification(message, 'success');
        } else {
            showNotification('Error matching peaks: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Manual Peak Management
// ============================================

async function addManualPeak() {
    const position = parseFloat(document.getElementById('manualPosition').value);
    const label = document.getElementById('manualLabel').value.trim();

    if (!label) {
        showNotification('Please enter a label', 'warning');
        return;
    }

    if (!peakEditorState.currentFileId) {
        showNotification('Please load a file first', 'warning');
        return;
    }

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/manual/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId,
                position: position,
                label: label
            })
        });

        const result = await response.json();

        if (result.success) {
            result.peak.visible = true;
            result.peak.editable = true;
            peakEditorState.peaks.push(result.peak);

            // Clear input
            document.getElementById('manualLabel').value = '';

            updatePeakList();
            refreshPlot();

            showNotification('Peak added successfully', 'success');
        } else {
            showNotification('Error adding peak: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

function editPeak(index) {
    const peak = peakEditorState.peaks[index];

    peakEditorState.editingPeak = { index, peak };

    document.getElementById('editPosition').value = peak.position;
    document.getElementById('editLabels').value = Array.isArray(peak.labels) ? peak.labels.join(', ') : peak.labels;

    document.getElementById('editPeakModal').style.display = 'block';
}

async function saveEditedPeak() {
    if (!peakEditorState.editingPeak) return;

    const { index, peak } = peakEditorState.editingPeak;
    const newPosition = parseFloat(document.getElementById('editPosition').value);
    const newLabelsStr = document.getElementById('editLabels').value;
    const newLabels = newLabelsStr.split(',').map(l => l.trim()).filter(l => l);

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId,
                peak_index: index,
                peak_type: peak.type || 'matched',
                new_position: newPosition,
                new_labels: newLabels
            })
        });

        const result = await response.json();

        if (result.success) {
            // Update local state
            peakEditorState.peaks[index].position = newPosition;
            peakEditorState.peaks[index].labels = newLabels;

            closeEditModal();
            updatePeakList();
            refreshPlot();

            showNotification('Peak updated successfully', 'success');
        } else {
            showNotification('Error updating peak: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

function closeEditModal() {
    document.getElementById('editPeakModal').style.display = 'none';
    peakEditorState.editingPeak = null;
}

async function togglePeak(index) {
    const peak = peakEditorState.peaks[index];
    peak.visible = !peak.visible;

    updatePeakList();
    refreshPlot();
}

async function deletePeak(index) {
    if (!confirm('Are you sure you want to delete this peak?')) {
        return;
    }

    const peak = peakEditorState.peaks[index];

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/remove', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId,
                peak_index: index,
                peak_type: peak.type || 'matched'
            })
        });

        const result = await response.json();

        if (result.success) {
            peakEditorState.peaks.splice(index, 1);

            updatePeakList();
            refreshPlot();

            showNotification('Peak deleted', 'success');
        } else {
            showNotification('Error deleting peak: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Peak List UI
// ============================================

function updatePeakList() {
    const container = document.getElementById('peakListContainer');

    if (peakEditorState.peaks.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📋</div>
                <div class="empty-state-text">No peaks detected yet</div>
            </div>
        `;
        updateStats();
        return;
    }

    // Detect overlapping peaks (within 2 degrees)
    const OVERLAP_THRESHOLD = 2.0; // degrees
    const sortedByPosition = [...peakEditorState.peaks].sort((a, b) => a.position - b.position);

    // Mark peaks with overlap issues
    peakEditorState.peaks.forEach((peak, idx) => {
        peak.hasOverlap = false;
        peak.overlapCount = 0;

        // Check distance to nearby peaks
        sortedByPosition.forEach(otherPeak => {
            if (peak !== otherPeak) {
                const distance = Math.abs(peak.position - otherPeak.position);
                if (distance < OVERLAP_THRESHOLD && distance > 0) {
                    peak.hasOverlap = true;
                    peak.overlapCount++;
                }
            }
        });
    });

    // Sort peaks: overlapping ones first, then by position
    const sortedPeaks = [...peakEditorState.peaks].sort((a, b) => {
        // First, sort by overlap (overlapping peaks first)
        if (a.hasOverlap && !b.hasOverlap) return -1;
        if (!a.hasOverlap && b.hasOverlap) return 1;

        // Then by position
        return a.position - b.position;
    });

    container.innerHTML = '';

    // Add overlap warning header if there are overlapping peaks
    const overlapCount = peakEditorState.peaks.filter(p => p.hasOverlap).length;
    if (overlapCount > 0) {
        const warningHeader = document.createElement('div');
        warningHeader.className = 'overlap-warning';
        warningHeader.innerHTML = `
            <strong>⚠️ ${overlapCount} peak${overlapCount > 1 ? 's' : ''} with potential overlap</strong>
            <p style="font-size: 0.85rem; margin: 0.25rem 0 0 0;">Use arrow buttons to adjust label positions.</p>
        `;
        container.appendChild(warningHeader);
    }

    sortedPeaks.forEach((peak, displayIndex) => {
        const actualIndex = peakEditorState.peaks.indexOf(peak);
        const item = document.createElement('div');
        item.className = `peak-item ${!peak.visible ? 'hidden' : ''} ${peak.hasOverlap ? 'has-overlap' : ''}`;

        const labels = Array.isArray(peak.labels) ? peak.labels : [peak.labels];
        const labelsText = labels.join(', ') || 'Unlabeled';
        const type = peak.type || 'auto';

        item.innerHTML = `
            <div class="peak-item-header">
                <span class="peak-label">${labelsText}</span>
                <div style="display: flex; gap: 0.25rem; align-items: center;">
                    ${peak.hasOverlap ? '<span class="overlap-badge" title="May overlap with nearby peaks">⚠️</span>' : ''}
                    <span class="peak-type-badge ${type}">${type}</span>
                </div>
            </div>
            <div class="peak-item-info">
                Position: ${peak.position.toFixed(3)}° | Intensity: ${peak.intensity.toFixed(1)}
                ${peak.hasOverlap ? `<br><small style="color: #f59e0b;">Within 2° of ${peak.overlapCount} other peak${peak.overlapCount > 1 ? 's' : ''}</small>` : ''}
            </div>
            
            <!-- Arrow Controls for Label Position -->
            <div class="label-position-controls">
                <div class="position-label">Adjust Label Position:</div>
                <div class="arrow-buttons">
                    <button class="btn-arrow" onclick="moveLabelUp(${actualIndex})" title="Move label up">↑</button>
                    <div style="display: flex; gap: 0.25rem;">
                        <button class="btn-arrow" onclick="moveLabelLeft(${actualIndex})" title="Move label left">←</button>
                        <button class="btn-arrow" onclick="moveLabelDown(${actualIndex})" title="Move label down">↓</button>
                        <button class="btn-arrow" onclick="moveLabelRight(${actualIndex})" title="Move label right">→</button>
                    </div>
                    <button class="btn-reset-pos" onclick="resetSingleLabelPosition(${actualIndex})" title="Reset to default">↺</button>
                </div>
            </div>
            
            <div class="peak-item-actions">
                <button class="btn-edit" onclick="editPeak(${actualIndex})" title="Edit position and labels">Edit</button>
                <button class="btn-toggle" onclick="togglePeak(${actualIndex})">${peak.visible ? 'Hide' : 'Show'}</button>
                <button class="btn-delete" onclick="deletePeak(${actualIndex})">Delete</button>
            </div>
            ${peak.hasOverlap && labels.length > 1 ? `
                <div class="quick-actions">
                    <button class="btn-quick" onclick="simplifyPeakLabel(${actualIndex})" title="Keep only the first label">
                        Simplify to ${labels[0]}
                    </button>
                </div>
            ` : ''}
        `;

        container.appendChild(item);
    });

    updateStats();
}

// Arrow button functions for precise label positioning
const MOVE_STEP_Y = 2; // Vertical movement in intensity units
const MOVE_STEP_X = 0.3; // Horizontal movement in degrees

function moveLabelUp(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    peak.labelOffset = (peak.labelOffset || 3) + MOVE_STEP_Y;
    refreshPlot();
}

function moveLabelDown(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    peak.labelOffset = (peak.labelOffset || 3) - MOVE_STEP_Y;
    refreshPlot();
}

function moveLabelLeft(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    peak.labelXOffset = (peak.labelXOffset || 0) - MOVE_STEP_X;
    refreshPlot();
}

function moveLabelRight(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    peak.labelXOffset = (peak.labelXOffset || 0) + MOVE_STEP_X;
    refreshPlot();
}

function resetSingleLabelPosition(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    delete peak.labelOffset;
    delete peak.labelXOffset;
    refreshPlot();
    showNotification('Label position reset', 'success');
}

// Quick action to simplify overlapping peak labels
function simplifyPeakLabel(index) {
    const peak = peakEditorState.peaks[index];
    if (!peak) return;

    const labels = Array.isArray(peak.labels) ? peak.labels : [peak.labels];
    if (labels.length > 1) {
        // Keep only the first label
        peak.labels = [labels[0]];

        updatePeakList();
        refreshPlot();

        showNotification(`Simplified to ${labels[0]}`, 'success');
    }
}

function updateStats() {
    const total = peakEditorState.peaks.length;
    const visible = peakEditorState.peaks.filter(p => p.visible).length;

    document.getElementById('totalPeaks').textContent = `${total} peak${total !== 1 ? 's' : ''}`;
    document.getElementById('visiblePeaks').textContent = `${visible} visible`;
}

function filterPeaks() {
    const filter = document.getElementById('peakFilter').value.toLowerCase();
    const items = document.querySelectorAll('.peak-item');

    items.forEach(item => {
        const text = item.textContent.toLowerCase();
        item.style.display = text.includes(filter) ? 'block' : 'none';
    });
}

function showAllPeaks() {
    peakEditorState.peaks.forEach(peak => peak.visible = true);
    updatePeakList();
    refreshPlot();
}

function hideAllPeaks() {
    peakEditorState.peaks.forEach(peak => peak.visible = false);
    updatePeakList();
    refreshPlot();
}

function deleteAllPeaks() {
    if (!confirm('Are you sure you want to delete all peaks?')) {
        return;
    }

    peakEditorState.peaks = [];
    updatePeakList();
    refreshPlot();
    showNotification('All peaks cleared', 'success');
}

// ============================================
// Plot Creation
// ============================================

function createPeakPlot() {
    if (!peakEditorState.plotData) {
        return;
    }

    const container = document.getElementById('peakPlotContainer');

    // Get styling options
    const lineColor = document.getElementById('customColor').value;
    const lineWidth = parseFloat(document.getElementById('lineWidth').value);
    const sampleName = document.getElementById('sampleName').value || peakEditorState.plotData.filename.replace('.asc', '');
    const icsdCode = document.getElementById('icsdCode').value;

    // Normalize intensity
    const intensity = peakEditorState.plotData.intensity;
    const maxIntensity = Math.max(...intensity);
    const normalizedIntensity = intensity.map(val => (val / maxIntensity) * 100);

    const trace = {
        x: peakEditorState.plotData.two_theta,
        y: normalizedIntensity,
        type: 'scatter',
        mode: 'lines',
        name: '',  // No legend, we'll use annotation
        line: {
            color: lineColor,
            width: lineWidth
        },
        showlegend: false
    };

    // Create sample info annotation (inside plot area)
    const legendFontSize = parseInt(document.getElementById('legendFontSize').value);

    // Default position or custom position
    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }

    const sampleAnnotations = [];

    // Sample name annotation
    if (sampleName) {
        sampleAnnotations.push({
            x: peakEditorState.legendPosition.x,
            y: peakEditorState.legendPosition.y,
            xref: 'paper',
            yref: 'paper',
            text: sampleName,
            showarrow: false,
            font: {
                size: legendFontSize,
                family: 'Arial',
                color: 'black',
                weight: 'bold'
            },
            xanchor: 'left',
            yanchor: 'top',
            align: 'left'
        });
    }

    // ICSD code annotation (below sample name)
    if (icsdCode) {
        sampleAnnotations.push({
            x: peakEditorState.legendPosition.x,
            y: peakEditorState.legendPosition.y - 0.06,  // Offset below sample name
            xref: 'paper',
            yref: 'paper',
            text: icsdCode,
            showarrow: false,
            font: {
                size: legendFontSize - 2,
                family: 'Arial',
                color: 'black'
            },
            xanchor: 'left',
            yanchor: 'top',
            align: 'left'
        });
    }

    // Add line indicator for sample name
    const lineIndicator = {
        type: 'line',
        xref: 'paper',
        yref: 'paper',
        x0: peakEditorState.legendPosition.x - 0.06,
        y0: peakEditorState.legendPosition.y - 0.008,
        x1: peakEditorState.legendPosition.x - 0.01,
        y1: peakEditorState.legendPosition.y - 0.008,
        line: {
            color: lineColor,
            width: lineWidth
        }
    };

    const layout = {
        title: '',
        autosize: true,
        xaxis: {
            title: '2θ (Degree)',
            showgrid: peakEditorState.showGrid,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            titlefont: { size: 16, family: 'Arial', color: 'black' },
            tickfont: { size: 14, family: 'Arial', color: 'black' }
        },
        yaxis: {
            title: 'Intensity (a.u.)',
            showgrid: peakEditorState.showGrid,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            titlefont: { size: 16, family: 'Arial', color: 'black' },
            tickfont: { size: 14, family: 'Arial', color: 'black' }
        },
        plot_bgcolor: 'white',
        paper_bgcolor: 'white',
        showlegend: false,
        annotations: sampleAnnotations,
        shapes: [lineIndicator],
        margin: { l: 80, r: 80, t: 50, b: 80 }
    };

    const config = {
        responsive: true,
        displayModeBar: true,
        modeBarButtonsToRemove: ['lasso2d', 'select2d']
    };

    Plotly.newPlot(container, [trace], layout, config);

    // Add click handler for manual peak addition
    container.on('plotly_click', function (data) {
        const point = data.points[0];
        document.getElementById('manualPosition').value = point.x.toFixed(2);
    });
}

// Update plot style (color, line width, sample info)
function updatePlotStyle() {
    createPeakPlot();
    refreshPlot(); // Refresh to update peak labels
}

// Set plot color from preset buttons
function setPlotColor(color) {
    document.getElementById('customColor').value = color;
    updatePlotStyle();
}

// Legend positioning functions
const LEGEND_MOVE_STEP = 0.02;

function moveLegendUp() {
    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }
    peakEditorState.legendPosition.y = Math.min(0.98, peakEditorState.legendPosition.y + LEGEND_MOVE_STEP);
    updatePlotStyle();
}

function moveLegendDown() {
    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }
    peakEditorState.legendPosition.y = Math.max(0.1, peakEditorState.legendPosition.y - LEGEND_MOVE_STEP);
    updatePlotStyle();
}

function moveLegendLeft() {
    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }
    peakEditorState.legendPosition.x = Math.max(0.2, peakEditorState.legendPosition.x - LEGEND_MOVE_STEP);
    updatePlotStyle();
}

function moveLegendRight() {
    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }
    peakEditorState.legendPosition.x = Math.min(0.98, peakEditorState.legendPosition.x + LEGEND_MOVE_STEP);
    updatePlotStyle();
}

function resetLegendPosition() {
    peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    updatePlotStyle();
    showNotification('Legend position reset', 'success');
}

function refreshPlot() {
    if (!peakEditorState.plotData) {
        return;
    }

    const container = document.getElementById('peakPlotContainer');
    const labelSize = parseInt(document.getElementById('labelSize').value);
    const labelFormat = document.getElementById('labelFormat').value;
    const labelFontFamily = document.getElementById('labelFontFamily').value;
    const labelBold = document.getElementById('labelBold').checked;
    const labelItalic = document.getElementById('labelItalic').checked;
    const labelColor = document.getElementById('labelColor').value;

    // Get visible peaks
    const visiblePeaks = peakEditorState.peaks.filter(p => p.visible);

    // Calculate max intensity for normalization
    const maxIntensity = Math.max(...peakEditorState.plotData.intensity);

    // Create annotations for peaks with custom X and Y positioning
    const peakAnnotations = visiblePeaks.map((peak, idx) => {
        const labels = Array.isArray(peak.labels) ? peak.labels : [peak.labels];
        const labelText = labelFormat === 'comma' ? labels.join(', ') : labels.join('');

        // Normalize peak intensity
        const normalizedY = (peak.intensity / maxIntensity) * 100;

        // Use custom offsets if set, otherwise defaults
        const yOffset = peak.labelOffset || 3;
        const xOffset = peak.labelXOffset || 0;

        // Build font string with bold/italic
        let fontWeight = labelBold ? 'bold' : 'normal';
        let fontStyle = labelItalic ? 'italic' : 'normal';

        return {
            x: peak.position + xOffset,  // Apply horizontal offset
            y: normalizedY + yOffset,     // Apply vertical offset
            text: labelText,
            showarrow: false,
            font: {
                size: labelSize,
                color: labelColor,
                family: labelFontFamily,
                weight: fontWeight,
                style: fontStyle
            },
            textangle: 90,
            xanchor: 'center',
            yanchor: 'bottom'
        };
    });

    // Add sample info annotations
    const sampleName = document.getElementById('sampleName').value;
    const icsdCode = document.getElementById('icsdCode').value;
    const legendFontSize = parseInt(document.getElementById('legendFontSize').value);
    const lineColor = document.getElementById('customColor').value;
    const lineWidth = parseFloat(document.getElementById('lineWidth').value);

    if (!peakEditorState.legendPosition) {
        peakEditorState.legendPosition = { x: 0.75, y: 0.95 };
    }

    const sampleAnnotations = [];

    // Sample name annotation
    if (sampleName) {
        sampleAnnotations.push({
            x: peakEditorState.legendPosition.x,
            y: peakEditorState.legendPosition.y,
            xref: 'paper',
            yref: 'paper',
            text: sampleName,
            showarrow: false,
            font: {
                size: legendFontSize,
                family: 'Arial',
                color: 'black',
                weight: 'bold'
            },
            xanchor: 'left',
            yanchor: 'top',
            align: 'left'
        });
    }

    // ICSD code annotation
    if (icsdCode) {
        sampleAnnotations.push({
            x: peakEditorState.legendPosition.x,
            y: peakEditorState.legendPosition.y - 0.06,
            xref: 'paper',
            yref: 'paper',
            text: icsdCode,
            showarrow: false,
            font: {
                size: legendFontSize - 2,
                family: 'Arial',
                color: 'black'
            },
            xanchor: 'left',
            yanchor: 'top',
            align: 'left'
        });
    }

    // Combine all annotations
    const allAnnotations = [...peakAnnotations, ...sampleAnnotations];

    // Line indicator shape
    const lineIndicator = {
        type: 'line',
        xref: 'paper',
        yref: 'paper',
        x0: peakEditorState.legendPosition.x - 0.06,
        y0: peakEditorState.legendPosition.y - 0.008,
        x1: peakEditorState.legendPosition.x - 0.01,
        y1: peakEditorState.legendPosition.y - 0.008,
        line: {
            color: lineColor,
            width: lineWidth
        }
    };

    const shapes = sampleName ? [lineIndicator] : [];

    Plotly.relayout(container, {
        annotations: allAnnotations,
        shapes: shapes,
        'xaxis.showgrid': peakEditorState.showGrid,
        'yaxis.showgrid': peakEditorState.showGrid,
        // Enable drag mode
        dragmode: peakEditorState.editMode ? 'pan' : 'zoom'
    });
}

// Setup drag-and-drop for annotations
function setupDragListeners(container) {
    container.removeAllListeners('plotly_relayout');

    container.on('plotly_relayout', function (eventData) {
        // Check if annotation was moved
        Object.keys(eventData).forEach(key => {
            if (key.startsWith('annotations[')) {
                // Extract annotation index
                const match = key.match(/annotations\[(\d+)\]/);
                if (match) {
                    const annotationIndex = parseInt(match[1]);
                    const visiblePeaks = peakEditorState.peaks.filter(p => p.visible);

                    if (annotationIndex < visiblePeaks.length) {
                        const peak = visiblePeaks[annotationIndex];
                        const actualIndex = peakEditorState.peaks.indexOf(peak);

                        // Get new y position from event data
                        const yKey = `annotations[${annotationIndex}].y`;
                        if (eventData[yKey] !== undefined) {
                            const maxIntensity = Math.max(...peakEditorState.plotData.intensity);
                            const normalizedY = (peak.intensity / maxIntensity) * 100;
                            const newOffset = eventData[yKey] - normalizedY;

                            // Store custom offset
                            peakEditorState.peaks[actualIndex].labelOffset = newOffset;

                            console.log(`Updated label offset for peak ${actualIndex} to ${newOffset.toFixed(1)}`);
                        }
                    }
                }
            }
        });
    });
}

// Toggle edit mode for dragging labels
function toggleEditMode() {
    peakEditorState.editMode = !peakEditorState.editMode;

    const btn = document.getElementById('editModeBtn');
    if (peakEditorState.editMode) {
        btn.textContent = '🔓 Unlock Mode (Drag Labels)';
        btn.style.background = '#10b981';
        showNotification('Edit mode ON - You can now drag labels to reposition them', 'info');
    } else {
        btn.textContent = '🔒 Lock Labels';
        btn.style.background = '#667eea';
        showNotification('Edit mode OFF - Labels are locked', 'info');
    }

    refreshPlot();
}

// Reset all label offsets to default
function resetLabelPositions() {
    if (!confirm('Reset all label positions to default?')) {
        return;
    }

    peakEditorState.peaks.forEach(peak => {
        delete peak.labelOffset;
    });

    refreshPlot();
    showNotification('All label positions reset', 'success');
}

// ============================================
// Plot Controls
// ============================================

function resetZoom() {
    const container = document.getElementById('peakPlotContainer');
    Plotly.relayout(container, {
        'xaxis.autorange': true,
        'yaxis.autorange': true
    });
}

function toggleGridlines() {
    peakEditorState.showGrid = !peakEditorState.showGrid;
    const btn = document.getElementById('gridBtn');
    btn.textContent = peakEditorState.showGrid ? 'Hide Grid' : 'Show Grid';
    refreshPlot();
}

// ============================================
// Export Functions
// ============================================

async function exportPeakList() {
    if (peakEditorState.peaks.length === 0) {
        showNotification('No peaks to export', 'warning');
        return;
    }

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: peakEditorState.currentFileId
            })
        });

        const result = await response.json();

        if (result.success) {
            // Download CSV
            const blob = new Blob([result.csv], { type: 'text/csv' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'peak_list.csv';
            a.click();
            window.URL.revokeObjectURL(url);

            showNotification('Peak list exported', 'success');
        } else {
            showNotification('Error exporting: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Helper to convert DataURL to Blob (Handles both Base64 and URL-encoded)
function dataURLtoBlob(dataurl) {
    try {
        var arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)[1];

        // Check if data is base64
        if (arr[0].indexOf('base64') >= 0) {
            var bstr = atob(arr[1]), n = bstr.length, u8arr = new Uint8Array(n);
            while (n--) {
                u8arr[n] = bstr.charCodeAt(n);
            }
            return new Blob([u8arr], { type: mime });
        } else {
            // It's likely URI encoded (like SVG) content
            var str = decodeURIComponent(arr[1]);
            return new Blob([str], { type: mime });
        }
    } catch (e) {
        console.error("DataURL conversion error:", e);
        return null;
    }
}

// Fallback: Open in new tab
function openInNewTab(dataUrl) {
    const win = window.open();
    if (win) {
        win.document.write('<img src="' + dataUrl + '" style="width:100%"/>');
        win.document.title = "Right Click to Save Image";
        win.document.body.style.margin = "0";
        win.document.body.style.display = "flex";
        win.document.body.style.justifyContent = "center";
        win.document.body.style.backgroundColor = "#e2e8f0";
    }
}

// Helper to trigger download from blob
function downloadBlob(blob, filename) {
    if (!blob) return false;

    try {
        if (window.navigator && window.navigator.msSaveOrOpenBlob) {
            // IE/Edge support
            window.navigator.msSaveOrOpenBlob(blob, filename);
            return true;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();

        setTimeout(function () {
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }, 100);
        return true;
    } catch (e) {
        console.error("Download failed:", e);
        return false;
    }
}

async function exportLabeledPlot() {
    if (!peakEditorState.plotData) {
        showNotification('No data to export', 'error');
        return;
    }

    showNotification('Generating high-quality plot on server... (Please wait)', 'info');

    try {
        // 1. Gather Plot Data
        const plotData = {
            two_theta: peakEditorState.plotData.two_theta,
            intensity: peakEditorState.plotData.intensity,
            filename: peakEditorState.plotData.filename
        };

        // 2. Gather Options

        // Peaks
        const visiblePeaks = peakEditorState.peaks.filter(p => p.visible).map(p => {
            const labels = Array.isArray(p.labels) ? p.labels : [p.labels];
            const labelFormat = document.getElementById('labelFormat').value;
            const labelText = labelFormat === 'comma' ? labels.join(', ') : labels.join('');

            return {
                position: p.position,
                intensity: p.intensity,
                labelText: labelText,
                xOffset: p.labelXOffset || 0,
                yOffset: p.labelOffset || 3,
                visible: true
            };
        });

        // Styling
        let lineColor = 'blue';
        const colorInput = document.getElementById('customColor');
        if (colorInput) lineColor = colorInput.value;

        const styling = {
            lineColor: lineColor,
            lineWidth: document.getElementById('lineWidth').value,
            showGrid: peakEditorState.showGrid
        };

        // Labels Style
        const labelOptions = {
            fontFamily: document.getElementById('labelFontFamily').value,
            fontSize: document.getElementById('labelSize').value,
            isBold: document.getElementById('labelBold').checked,
            isItalic: document.getElementById('labelItalic').checked,
            color: document.getElementById('labelColor').value
        };

        // Sample Info
        const sampleInfo = {
            sampleName: document.getElementById('sampleName').value,
            icsdCode: document.getElementById('icsdCode').value,
            fontSize: document.getElementById('legendFontSize').value,
            position: peakEditorState.legendPosition || { x: 0.75, y: 0.95 }
        };

        // 3. Send to Backend
        const response = await fetch('/api/export-plot', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                plotData: plotData,
                options: {
                    peaks: visiblePeaks,
                    labelOptions: labelOptions,
                    sampleInfo: sampleInfo,
                    ...styling
                }
            })
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || 'Server export failed');
        }

        // 4. Download Blob
        const blob = await response.blob();

        // Determine filename
        let filename = sampleInfo.sampleName || plotData.filename.replace('.asc', '');
        filename = filename.replace(/[^a-z0-9\-_]/gi, '_').toLowerCase() + '_high_res.png';

        downloadBlob(blob, filename);

        showNotification('High-Quality Export Complete! (Server-Side)', 'success');

    } catch (err) {
        console.error('Backend Export Failed:', err);
        showNotification('Export failed: ' + err.message, 'error');
    }
}

// Export as SVG for vector graphics (perfect quality)
function exportLabeledPlotSVG() {
    const container = document.getElementById('peakPlotContainer');

    // Get sample name for filename. Handle empty inputs safely.
    let sampleName = '';
    const nameInput = document.getElementById('sampleName');
    if (nameInput) sampleName = nameInput.value;

    if (!sampleName && peakEditorState.plotData) {
        sampleName = peakEditorState.plotData.filename.replace('.asc', '');
    }
    sampleName = sampleName || 'xrd_plot';

    const cleanName = sampleName.replace(/[^a-z0-9\-_]/gi, '_').replace(/_+/g, '_').toLowerCase();
    const filename = `${cleanName}.svg`;

    showNotification('Generating SVG...', 'info');

    Plotly.toImage(container, {
        format: 'svg',
        width: 1200,
        height: 900
    })
        .then(function (dataUrl) {
            let success = false;
            try {
                const blob = dataURLtoBlob(dataUrl);
                success = downloadBlob(blob, filename);
            } catch (e) { console.error("SVG Blob error:", e); }

            if (success) {
                showNotification('SVG Export complete!', 'success');
            } else {
                showNotification('Download blocked. Opening in new tab...', 'warning');
                openInNewTab(dataUrl);
            }
        })
        .catch(function (err) {
            console.error('SVG Export failed:', err);
            showNotification('SVG Export failed.', 'error');
        });
}

// ============================================
// Utility Functions
// ============================================

function showLoading(show) {
    document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    notification.style.cssText = `
        position: fixed;
        top: 100px;
        right: 20px;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        z-index: 4000;
        animation: slideIn 0.3s ease;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    `;

    const colors = {
        success: '#10b981',
        error: '#ef4444',
        warning: '#f59e0b',
        info: '#3b82f6'
    };
    notification.style.background = colors[type] || colors.info;

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Close modal when clicking outside
window.onclick = function (event) {
    const modal = document.getElementById('editPeakModal');
    if (event.target === modal) {
        closeEditModal();
    }
};

// ============================================
// Export Functions
// ============================================

function exportPlotWithProperName() {
    const container = document.getElementById('peakPlotContainer');

    if (!container || !container.data || container.data.length === 0) {
        showNotification('No plot to export', 'warning');
        return;
    }

    // Generate filename based on selected files
    let filename = 'XRD_Plot';

    if (peakEditorState.currentFileId) {
        // Get the ASC filename
        const ascSelect = document.getElementById('ascFileSelect');
        const selectedOption = ascSelect.options[ascSelect.selectedIndex];
        if (selectedOption && selectedOption.text) {
            // Remove .asc extension and use as base name
            filename = selectedOption.text.replace(/\.asc$/i, '');
        }
    }

    // Add timestamp for uniqueness
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    filename = `${filename}_labeled_${timestamp}`;

    // Use Plotly's native download with custom filename
    Plotly.downloadImage(container, {
        format: 'png',
        width: 1920,
        height: 1080,
        filename: filename
    });

    showNotification(`Exporting plot as ${filename}.png`, 'success');
}

// Generate proper filename for current plot
function generatePlotFilename() {
    let filename = 'XRD_Plot';

    if (peakEditorState.currentFileId) {
        const ascSelect = document.getElementById('ascFileSelect');
        const selectedOption = ascSelect.options[ascSelect.selectedIndex];
        if (selectedOption && selectedOption.text) {
            filename = selectedOption.text.replace(/\.asc$/i, '');
        }
    }

    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    return `${filename}_labeled_${timestamp}`;
}

// Update Plotly config to use proper filename for camera button
function updatePlotlyConfig(plotDiv) {
    if (!plotDiv) return;

    const filename = generatePlotFilename();

    // Update the plot's config to use custom filename for camera download
    Plotly.relayout(plotDiv, {
        'modebar': {
            'toImageButtonOptions': {
                format: 'png',
                filename: filename,
                height: 1080,
                width: 1920,
                scale: 1
            }
        }
    });
}
