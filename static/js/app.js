// ============================================
// XRD Plot Analyzer - Main JavaScript
// Handles all frontend logic, API calls, and interactive plotting
// ============================================

// Global state management
const appState = {
    ascFiles: {},           // Stores uploaded ASC file data
    rtfFiles: {},           // Stores uploaded RTF file data
    selectedFiles: [],      // Currently selected ASC files for visualization
    currentPlot: null,      // Current Plotly plot object
    matchedPeaks: [],       // Matched peaks from RTF
    visiblePeaks: {},       // Peak visibility toggles
    editMode: false,        // Whether plot is in edit mode
    detectedPeaks: null,    // Detected peaks data
    plotMode: 'overlay',    // Multi-plot mode: 'overlay', 'stacked', 'difference'
    plotSettings: {         // Current plot settings
        xMin: 5,
        xMax: 90,
        yMax: 110,
        lineWidth: 2,
        lineColor: '#0000FF',
        fontFamily: 'Times New Roman',
        sampleLabel: '',
        icsdCode: '',
        peakLabelSize: 12,
        labelFormat: 'stacked',
        showYAxis: false
    }
};

// ============================================
// File Upload Functions
// ============================================

// Upload ASC files to server
async function uploadASCFiles() {
    const fileInput = document.getElementById('ascFiles');
    const files = fileInput.files;

    if (files.length === 0) {
        showNotification('Please select ASC files to upload', 'warning');
        return;
    }

    showLoading(true);

    const formData = new FormData();
    for (let file of files) {
        formData.append('files', file);
    }

    try {
        const response = await fetch('/api/upload/asc', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success) {
            // Store file data in state
            for (let file of result.files) {
                appState.ascFiles[file.id] = file;
            }

            // Update UI
            updateASCFileList();
            updateDataSelectionCheckboxes();

            showNotification(`Successfully uploaded ${result.files.length} ASC file(s)`, 'success');
        } else {
            showNotification('Error uploading files: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Upload RTF files to server
async function uploadRTFFiles() {
    const fileInput = document.getElementById('rtfFiles');
    const files = fileInput.files;

    if (files.length === 0) {
        showNotification('Please select RTF files to upload', 'warning');
        return;
    }

    showLoading(true);

    const formData = new FormData();
    for (let file of files) {
        formData.append('files', file);
    }

    try {
        const response = await fetch('/api/upload/rtf', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success) {
            // Store file data in state
            for (let file of result.files) {
                appState.rtfFiles[file.id] = file;
            }

            // Update UI
            updateRTFFileList();

            showNotification(`Successfully uploaded ${result.files.length} RTF file(s)`, 'success');
        } else {
            showNotification('Error uploading files: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// UI Update Functions
// ============================================

// Update ASC file list display
function updateASCFileList() {
    const container = document.getElementById('ascFileList');
    container.innerHTML = '';

    for (let [id, file] of Object.entries(appState.ascFiles)) {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <div>
                <div class="file-item-name">${file.filename}</div>
                <div class="file-item-info">${file.points} points | ${file.range[0].toFixed(1)}° - ${file.range[1].toFixed(1)}°</div>
            </div>
        `;
        container.appendChild(item);
    }
}

// Update RTF file list display
function updateRTFFileList() {
    const container = document.getElementById('rtfFileList');
    container.innerHTML = '';

    for (let [id, file] of Object.entries(appState.rtfFiles)) {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <div>
                <div class="file-item-name">${file.filename}</div>
                <div class="file-item-info">${file.peak_count} peaks</div>
            </div>
        `;
        container.appendChild(item);
    }
}

// Update data selection checkboxes
function updateDataSelectionCheckboxes() {
    const container = document.getElementById('ascCheckboxes');
    container.innerHTML = '';

    for (let [id, file] of Object.entries(appState.ascFiles)) {
        const item = document.createElement('div');
        item.className = 'checkbox-item';
        item.innerHTML = `
            <input type="checkbox" id="select_${id}" value="${id}" onchange="toggleFileSelection('${id}')">
            <label for="select_${id}">${file.filename}</label>
        `;
        container.appendChild(item);
    }

    // Add event listeners for plot mode radio buttons
    const plotModeRadios = document.querySelectorAll('input[name="plotMode"]');
    plotModeRadios.forEach(radio => {
        radio.addEventListener('change', function () {
            appState.plotMode = this.value;
            // Show/hide stacked controls
            const stackedControls = document.getElementById('stackedControls');
            if (stackedControls) {
                stackedControls.style.display = this.value === 'stacked' ? 'block' : 'none';
            }
            // Auto-update if files are selected
            if (appState.selectedFiles.length > 0) {
                updateVisualization();
            }
        });
    });
}

// Update peak matching ASC select dropdown
function updatePeakASCSelect() {
    const select = document.getElementById('peakASCSelect');
    select.innerHTML = '<option value="">-- Select ASC File --</option>';

    for (let [id, file] of Object.entries(appState.ascFiles)) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = file.filename;
        select.appendChild(option);
    }
}

// Update peak matching RTF select dropdown
function updatePeakRTFSelect() {
    const select = document.getElementById('peakRTFSelect');
    select.innerHTML = '<option value="">-- Select RTF File --</option>';

    for (let [id, file] of Object.entries(appState.rtfFiles)) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = file.filename;
        select.appendChild(option);
    }
}

// ============================================
// Data Selection & Visualization
// ============================================

// Toggle file selection for visualization
function toggleFileSelection(fileId) {
    const checkbox = document.getElementById(`select_${fileId}`);

    if (checkbox.checked) {
        if (!appState.selectedFiles.includes(fileId)) {
            appState.selectedFiles.push(fileId);
        }
    } else {
        appState.selectedFiles = appState.selectedFiles.filter(id => id !== fileId);
    }

    // Show/hide multi-plot mode controls
    const multiPlotMode = document.getElementById('multiPlotMode');
    if (multiPlotMode) {
        multiPlotMode.style.display = appState.selectedFiles.length > 1 ? 'block' : 'none';
    }
}

// Update visualization based on selected files
async function updateVisualization() {
    console.log('updateVisualization called');
    console.log('Selected files:', appState.selectedFiles);

    if (appState.selectedFiles.length === 0) {
        showNotification('Please select at least one ASC file', 'warning');
        return;
    }

    showLoading(true);

    try {
        // Single file mode
        if (appState.selectedFiles.length === 1) {
            const response = await fetch('/api/data/get', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_ids: appState.selectedFiles,
                    combine: false
                })
            });

            const result = await response.json();

            if (result.success) {
                createPlot(result.data);
                showNotification('Visualization updated', 'success');
            } else {
                showNotification('Error getting data: ' + result.error, 'error');
            }
        }
        // Multi-file mode
        else {
            const plotMode = appState.plotMode;
            const params = {};

            if (plotMode === 'stacked') {
                const offsetInput = document.getElementById('stackOffset');
                params.offset_percent = offsetInput ? parseInt(offsetInput.value) : 20;
            }

            const response = await fetch('/api/create-multi-plot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_ids: appState.selectedFiles,
                    mode: plotMode,
                    params: params
                })
            });

            const result = await response.json();

            if (result.success) {
                createMultiPlot(result);
                showNotification(`${plotMode.charAt(0).toUpperCase() + plotMode.slice(1)} plot created`, 'success');
            } else {
                showNotification('Error creating plot: ' + result.error, 'error');
            }
        }
    } catch (error) {
        console.error('Network error:', error);
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Baseline Subtraction
// ============================================

// Setup baseline method change listeners
document.addEventListener('DOMContentLoaded', function () {
    const methodRadios = document.querySelectorAll('input[name="baselineMethod"]');
    methodRadios.forEach(radio => {
        radio.addEventListener('change', function () {
            // Hide all param sections
            document.getElementById('alsParams').style.display = 'none';
            document.getElementById('simpleParams').style.display = 'none';

            // Show relevant param section
            if (this.value === 'als') {
                document.getElementById('alsParams').style.display = 'block';
            } else if (this.value === 'simple') {
                document.getElementById('simpleParams').style.display = 'block';
            }
        });
    });

    // Smoothing checkbox listener
    document.getElementById('applySmoothing').addEventListener('change', function () {
        document.getElementById('smoothParams').style.display = this.checked ? 'block' : 'none';
    });
});

// Apply baseline subtraction to selected file
async function applyBaselineSubtraction() {
    // Get selected method
    const method = document.querySelector('input[name="baselineMethod"]:checked').value;

    if (method === 'none') {
        showNotification('Please select a baseline subtraction method', 'warning');
        return;
    }

    // Get selected file (use first selected file)
    if (appState.selectedFiles.length === 0) {
        showNotification('Please select an ASC file first', 'warning');
        return;
    }

    const fileId = appState.selectedFiles[0];

    // Collect parameters
    const params = {};

    if (method === 'als') {
        params.lambda = parseFloat(document.getElementById('alsLambda').value);
        params.p = parseFloat(document.getElementById('alsP').value);
        params.niter = parseInt(document.getElementById('alsIter').value);
    } else if (method === 'simple') {
        params.window = parseInt(document.getElementById('simpleWindow').value);
    }

    // Add smoothing params if enabled
    if (document.getElementById('applySmoothing').checked) {
        params.smooth = true;
        params.smooth_window = parseInt(document.getElementById('smoothWindow').value);
    }

    showLoading(true);

    try {
        const response = await fetch('/api/process/baseline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_id: fileId,
                method: method,
                params: params
            })
        });

        const result = await response.json();

        if (result.success) {
            showNotification('Baseline subtraction applied successfully', 'success');
            // Refresh visualization
            updateVisualization();
        } else {
            showNotification('Error applying baseline: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Peak Matching & Labeling
// ============================================

// Match peaks from RTF to XRD data
async function matchPeaks() {
    const ascId = document.getElementById('peakASCSelect').value;
    const rtfId = document.getElementById('peakRTFSelect').value;

    if (!ascId || !rtfId) {
        showNotification('Please select both ASC and RTF files', 'warning');
        return;
    }

    const intensityThreshold = parseFloat(document.getElementById('intensityThreshold').value);
    const groupTolerance = parseFloat(document.getElementById('groupTolerance').value);

    showLoading(true);

    try {
        const response = await fetch('/api/peaks/match', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                asc_id: ascId,
                rtf_id: rtfId,
                intensity_threshold: intensityThreshold,
                group_tolerance: groupTolerance
            })
        });

        const result = await response.json();

        if (result.success) {
            appState.matchedPeaks = result.peaks;

            // Initialize all peaks as visible
            appState.visiblePeaks = {};
            result.peaks.forEach((peak, idx) => {
                appState.visiblePeaks[idx] = true;
            });

            // Update peak controls UI
            updatePeakControls();

            // Refresh plot with peaks
            updateVisualization();

            showNotification(`Matched ${result.peaks.length} peaks`, 'success');
        } else {
            showNotification('Error matching peaks: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// Update peak visibility controls
function updatePeakControls() {
    const container = document.getElementById('peakToggles');
    const controlsSection = document.getElementById('peakControls');

    if (appState.matchedPeaks.length === 0) {
        controlsSection.style.display = 'none';
        return;
    }

    controlsSection.style.display = 'block';
    container.innerHTML = '';

    const labelFormat = document.getElementById('labelFormat').value;

    appState.matchedPeaks.forEach((peak, idx) => {
        // Format label based on setting
        let labelText;
        if (labelFormat === 'comma') {
            labelText = peak.labels.join(', ');
        } else {
            labelText = peak.labels.join('');
        }

        const item = document.createElement('div');
        item.className = 'peak-toggle-item' + (appState.visiblePeaks[idx] ? ' active' : '');
        item.innerHTML = `
            <input type="checkbox" id="peak_${idx}" ${appState.visiblePeaks[idx] ? 'checked' : ''} 
                   onchange="togglePeakVisibility(${idx})" style="margin-right: 0.5rem;">
            <label for="peak_${idx}" style="cursor: pointer; font-size: 0.875rem;">
                ${labelText}<br>
                <small style="color: #64748b;">${peak.position.toFixed(2)}°</small>
            </label>
        `;

        item.onclick = function (e) {
            if (e.target.tagName !== 'INPUT') {
                const checkbox = item.querySelector('input');
                checkbox.checked = !checkbox.checked;
                togglePeakVisibility(idx);
            }
        };

        container.appendChild(item);
    });
}

// Toggle individual peak visibility
function togglePeakVisibility(peakIdx) {
    const checkbox = document.getElementById(`peak_${peakIdx}`);
    appState.visiblePeaks[peakIdx] = checkbox.checked;

    // Update peak toggle item styling
    const item = checkbox.closest('.peak-toggle-item');
    if (checkbox.checked) {
        item.classList.add('active');
    } else {
        item.classList.remove('active');
    }

    // Refresh plot
    updateVisualization();
}

// ============================================
// Plot Creation & Management
// ============================================

// Create interactive Plotly plot
function createPlot(dataArray) {
    console.log('createPlot called with data:', dataArray);
    const container = document.getElementById('plotContainer');
    console.log('Plot container element:', container);

    if (!container) {
        console.error('Plot container not found!');
        return;
    }

    if (!window.Plotly) {
        console.error('Plotly library not loaded!');
        showNotification('Plotly library not loaded. Please refresh the page.', 'error');
        return;
    }

    // Prepare traces for each dataset
    const traces = [];

    // Color palette for multiple files
    const colorPalette = [
        '#0000FF',  // Blue
        '#FF0000',  // Red
        '#00AA00',  // Green
        '#FF8C00',  // Dark Orange
        '#9400D3',  // Dark Violet
        '#00CED1',  // Dark Turquoise
        '#FF1493',  // Deep Pink
        '#8B4513',  // Saddle Brown
        '#2F4F4F',  // Dark Slate Gray
        '#DC143C'   // Crimson
    ];

    // Determine if we're showing single or multiple plots
    const isSinglePlot = dataArray.length === 1;

    // Find max intensity across all datasets for normalization
    let globalMaxIntensity = 0;
    dataArray.forEach(dataset => {
        const maxInDataset = Math.max(...dataset.intensity);
        if (maxInDataset > globalMaxIntensity) {
            globalMaxIntensity = maxInDataset;
        }
    });

    console.log('Global max intensity:', globalMaxIntensity);
    console.log('Number of datasets:', dataArray.length);
    console.log('Single plot mode:', isSinglePlot);

    let annotations = []; // Initialize annotations array here
    const shapes = []; // Initialize shapes array here

    dataArray.forEach((dataset, idx) => {
        // Normalize intensity to 0-100 range
        const normalizedIntensity = dataset.intensity.map(val =>
            globalMaxIntensity > 0 ? (val / globalMaxIntensity) * 100 : 0
        );

        // Extract sample name from filename (remove .asc extension)
        const sampleName = dataset.filename.replace(/\.asc$/i, '');

        // Store sample name in appState for editing
        if (!appState.sampleNames) {
            appState.sampleNames = {};
        }
        appState.sampleNames[dataset.id] = sampleName;

        console.log(`Dataset ${idx} (${dataset.filename}):`, {
            points: dataset.two_theta.length,
            originalMax: Math.max(...dataset.intensity),
            normalizedMax: Math.max(...normalizedIntensity),
            color: colorPalette[idx % colorPalette.length]
        });

        const trace = {
            x: dataset.two_theta,
            y: normalizedIntensity,
            type: 'scatter',
            mode: 'lines',
            name: sampleName,
            line: {
                color: isSinglePlot ? appState.plotSettings.lineColor : colorPalette[idx % colorPalette.length],
                width: appState.plotSettings.lineWidth
            },
            hovertemplate: `<b>${sampleName}</b><br>` +
                `2θ: %{x:.2f}°<br>` +
                `Intensity: %{customdata:.1f}<br>` +
                `<extra></extra>`,
            customdata: dataset.intensity // Store original intensity for hover
        };
        traces.push(trace);
    });

    console.log('Created traces:', traces.length);

    // Add peak annotations if available
    // const annotations = annotations || []; // This line is now redundant as annotations is declared above
    // const shapes = []; // This line is now redundant as shapes is declared above

    if (appState.matchedPeaks.length > 0) {
        const labelFormat = appState.plotSettings.labelFormat;

        appState.matchedPeaks.forEach((peak, idx) => {
            if (!appState.visiblePeaks[idx]) return;

            // Format label
            let labelText;
            if (labelFormat === 'comma') {
                labelText = peak.labels.join(', ');
            } else {
                labelText = peak.labels.join('');
            }

            // Add vertical line at peak position
            shapes.push({
                type: 'line',
                x0: peak.position,
                x1: peak.position,
                y0: 0,
                y1: peak.intensity,
                line: {
                    color: 'rgba(255, 0, 0, 0.3)',
                    width: 1,
                    dash: 'dot'
                }
            });

            // Add peak label annotation
            annotations.push({
                x: peak.position,
                y: peak.intensity + (appState.plotSettings.yMax * 0.05),
                text: labelText,
                showarrow: false,
                font: {
                    size: appState.plotSettings.peakLabelSize,
                    family: appState.plotSettings.fontFamily,
                    color: 'black'
                },
                textangle: 90,
                xanchor: 'center',
                yanchor: 'bottom'
            });
        });
    }

    // Add sample label and ICSD code
    annotations.push({
        x: appState.plotSettings.xMax - 5,
        y: appState.plotSettings.yMax * 0.95,
        text: appState.plotSettings.sampleLabel,
        showarrow: false,
        font: {
            size: 14,
            family: appState.plotSettings.fontFamily,
            color: 'black'
        },
        xanchor: 'right',
        yanchor: 'top'
    });

    annotations.push({
        x: appState.plotSettings.xMax - 5,
        y: appState.plotSettings.yMax * 0.88,
        text: appState.plotSettings.icsdCode,
        showarrow: false,
        font: {
            size: 12,
            family: appState.plotSettings.fontFamily,
            color: 'black'
        },
        xanchor: 'right',
        yanchor: 'top'
    });

    // Layout configuration
    const layout = {
        title: '',
        autosize: true,
        width: null,
        height: null,
        xaxis: {
            title: {
                text: '2θ (Degree)',
                font: {
                    size: 18,
                    family: appState.plotSettings.fontFamily,
                    color: 'black'
                }
            },
            range: [appState.plotSettings.xMin, appState.plotSettings.xMax],
            showgrid: false,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            ticks: 'inside',
            tickfont: {
                size: 14,
                family: appState.plotSettings.fontFamily,
                color: 'black'
            }
        },
        yaxis: {
            title: {
                text: isSinglePlot ? 'Intensity (a.u.)' : (appState.plotSettings.showYAxis ? 'Intensity (a.u.)' : ''),
                font: {
                    size: 18,
                    family: appState.plotSettings.fontFamily,
                    color: 'black'
                }
            },
            range: [0, appState.plotSettings.yMax],
            showgrid: false,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            ticks: (isSinglePlot || appState.plotSettings.showYAxis) ? 'inside' : '',
            showticklabels: (isSinglePlot || appState.plotSettings.showYAxis),
            tickfont: {
                size: 14,
                family: appState.plotSettings.fontFamily,
                color: 'black'
            }
        },
        plot_bgcolor: 'white',
        paper_bgcolor: 'white',
        showlegend: !isSinglePlot, // Show legend for multiple plots
        legend: {
            x: 1.02,
            y: 1,
            xanchor: 'left',
            yanchor: 'top',
            font: {
                size: 12,
                family: appState.plotSettings.fontFamily
            },
            bgcolor: 'rgba(255, 255, 255, 0.8)',
            bordercolor: '#E2E8F0',
            borderwidth: 1
        },
        annotations: annotations,
        shapes: shapes,
        margin: {
            l: (isSinglePlot || appState.plotSettings.showYAxis) ? 80 : 50,
            r: isSinglePlot ? 50 : 150, // More space for legend in multiple plot mode
            t: 50,
            b: 80
        }
    };

    // Configuration for interactivity
    const config = {
        responsive: true,
        displayModeBar: true,
        modeBarButtonsToAdd: ['drawopenpath', 'eraseshape'],
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        toImageButtonOptions: {
            format: 'png',
            filename: 'xrd_plot',
            height: 900,
            width: 1200,
            scale: 2
        },
        editable: appState.editMode,
        edits: {
            annotationPosition: appState.editMode,
            annotationTail: appState.editMode,
            annotationText: appState.editMode
        }
    };

    // Create the plot
    Plotly.newPlot(container, traces, layout, config);

    appState.currentPlot = container;
}

// ============================================
// Plot Controls
// ============================================

// Reset zoom to default range
function resetZoom() {
    if (appState.currentPlot) {
        Plotly.relayout(appState.currentPlot, {
            'xaxis.range': [appState.plotSettings.xMin, appState.plotSettings.xMax],
            'yaxis.range': [0, appState.plotSettings.yMax]
        });
    }
}

// Toggle edit mode for annotations
function toggleEditMode() {
    appState.editMode = !appState.editMode;

    const btn = document.getElementById('editModeBtn');
    if (appState.editMode) {
        btn.textContent = 'Disable Edit Mode';
        btn.style.background = '#ef4444';
        showNotification('Edit mode enabled - you can now drag and edit annotations', 'info');
    } else {
        btn.textContent = 'Enable Edit Mode';
        btn.style.background = '';
        showNotification('Edit mode disabled', 'info');
    }

    // Refresh plot with new edit mode
    updateVisualization();
}

// Update plot settings from UI inputs
function updatePlotSettings() {
    appState.plotSettings = {
        xMin: parseFloat(document.getElementById('xMin').value),
        xMax: parseFloat(document.getElementById('xMax').value),
        yMax: parseFloat(document.getElementById('yMax').value),
        lineWidth: parseFloat(document.getElementById('lineWidth').value),
        lineColor: document.getElementById('lineColor').value,
        fontFamily: document.getElementById('fontFamily').value,
        sampleLabel: document.getElementById('sampleLabel').value,
        icsdCode: document.getElementById('icsdCode').value,
        peakLabelSize: parseInt(document.getElementById('peakLabelSize').value),
        labelFormat: document.getElementById('labelFormat').value,
        showYAxis: document.getElementById('showYAxis').checked
    };

    // Refresh visualization
    updateVisualization();

    // Update peak controls if label format changed
    if (appState.matchedPeaks.length > 0) {
        updatePeakControls();
    }

    showNotification('Plot settings updated', 'success');
}

// ============================================
// Export Functions
// ============================================

// Show export modal
function exportPlot() {
    if (!appState.currentPlot) {
        showNotification('No plot to export', 'warning');
        return;
    }

    document.getElementById('exportModal').style.display = 'block';
}

// Close export modal
function closeExportModal() {
    document.getElementById('exportModal').style.display = 'none';
}

// Download plot with specified settings
function downloadPlot() {
    const format = document.getElementById('exportFormat').value;
    const width = parseInt(document.getElementById('exportWidth').value);
    const height = parseInt(document.getElementById('exportHeight').value);
    const dpi = parseInt(document.getElementById('exportDPI').value);
    const filename = document.getElementById('exportFilename').value;

    // Calculate scale based on DPI (72 DPI is default)
    const scale = dpi / 72;

    Plotly.downloadImage(appState.currentPlot, {
        format: format,
        width: width,
        height: height,
        filename: filename,
        scale: scale
    });

    closeExportModal();
    showNotification(`Plot exported as ${format.toUpperCase()}`, 'success');
}

// ============================================
// Utility Functions
// ============================================

// Show/hide loading overlay
function showLoading(show) {
    document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

// Show notification toast
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    // Style the notification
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

    // Set color based on type
    const colors = {
        success: '#10b981',
        error: '#ef4444',
        warning: '#f59e0b',
        info: '#3b82f6'
    };
    notification.style.background = colors[type] || colors.info;

    // Add to page
    document.body.appendChild(notification);

    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Close modal when clicking outside
window.onclick = function (event) {
    const modal = document.getElementById('exportModal');
    if (event.target === modal) {
        closeExportModal();
    }
};

// ============================================
// Multi-Plot Visualization Functions
// ============================================

function createMultiPlot(result) {
    const container = document.getElementById('plotContainer');

    if (!window.Plotly) {
        console.error('Plotly library not loaded!');
        showNotification('Plotly library not loaded. Please refresh the page.', 'error');
        return;
    }

    const traces = [];
    const annotations = [];
    const shapes = [];

    if (result.mode === 'stacked') {
        // Stacked plot with vertical offsets
        result.data.forEach((dataset, idx) => {
            const trace = {
                x: dataset.two_theta,
                y: dataset.intensity,
                type: 'scatter',
                mode: 'lines',
                name: dataset.filename,
                line: {
                    color: dataset.color,
                    width: 2
                },
                hovertemplate: `<b>${dataset.filename}</b><br>` +
                    `2θ: %{x:.2f}°<br>` +
                    `Intensity: %{customdata:.1f}<br>` +
                    `<extra></extra>`,
                customdata: dataset.original_intensity
            };
            traces.push(trace);
        });

    } else if (result.mode === 'overlay') {
        // Overlay plot - all on same axes
        result.data.forEach((dataset, idx) => {
            const trace = {
                x: dataset.two_theta,
                y: dataset.intensity,
                type: 'scatter',
                mode: 'lines',
                name: dataset.filename,
                line: {
                    color: dataset.color,
                    width: 2
                }
            };
            traces.push(trace);
        });

    } else if (result.mode === 'difference') {
        // Difference plot
        result.data.forEach((dataset, idx) => {
            const trace = {
                x: dataset.two_theta,
                y: dataset.intensity,
                type: 'scatter',
                mode: 'lines',
                name: dataset.filename,
                line: {
                    color: dataset.color,
                    width: dataset.is_reference ? 3 : 2,
                    dash: dataset.is_reference ? 'solid' : 'solid'
                }
            };
            traces.push(trace);
        });

        // Add zero line for reference
        shapes.push({
            type: 'line',
            x0: result.common_theta_range[0],
            x1: result.common_theta_range[1],
            y0: 0,
            y1: 0,
            line: {
                color: 'black',
                width: 1,
                dash: 'dash'
            }
        });
    }

    const layout = {
        title: result.mode.charAt(0).toUpperCase() + result.mode.slice(1) + ' Plot',
        xaxis: {
            title: '2θ (Degree)',
            showgrid: true,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            gridcolor: '#e5e7eb'
        },
        yaxis: {
            title: result.mode === 'difference' ? 'Intensity Difference (a.u.)' : 'Intensity (a.u.)',
            showgrid: true,
            showline: true,
            linewidth: 2,
            linecolor: 'black',
            mirror: true,
            gridcolor: '#e5e7eb'
        },
        plot_bgcolor: 'white',
        paper_bgcolor: 'white',
        hovermode: 'x unified',
        showlegend: true,
        legend: {
            x: 1.02,
            y: 1,
            xanchor: 'left',
            yanchor: 'top',
            bgcolor: 'rgba(255,255,255,0.8)',
            bordercolor: '#ddd',
            borderwidth: 1
        },
        annotations: annotations,
        shapes: shapes,
        margin: { l: 80, r: 150, t: 80, b: 80 }
    };

    const config = {
        responsive: true,
        displayModeBar: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d']
    };

    Plotly.newPlot(container, traces, layout, config);
    appState.currentPlot = { traces, layout };
}

// ============================================
// Peak Detection Functions
// ============================================

async function detectPeaks(autoMode = false) {
    if (appState.selectedFiles.length === 0) {
        showNotification('Please select at least one ASC file', 'warning');
        return;
    }

    // Get parameters
    const params = autoMode ? {
        sensitivity: document.getElementById('peakSensitivity').value
    } : {
        min_intensity_percent: parseInt(document.getElementById('peakMinIntensity').value),
        distance: parseInt(document.getElementById('peakMinDistance').value),
        prominence: parseInt(document.getElementById('peakProminence').value) / 100.0 * 100,
        refine: document.getElementById('peakRefine').checked
    };

    showLoading(true);

    try {
        // Single file mode
        if (appState.selectedFiles.length === 1) {
            const fileId = appState.selectedFiles[0];

            const response = await fetch('/api/detect-peaks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_id: fileId,
                    params: params,
                    auto: autoMode
                })
            });

            const result = await response.json();

            if (result.success) {
                appState.detectedPeaks = result.peaks;
                displayPeakList(result.peaks);
                addPeaksToPlot(result.peaks);
                const modeText = autoMode ? 'Smart Search' : 'Manual Search';
                showNotification(`${modeText}: Detected ${result.peaks.count} peaks`, 'success');
            } else {
                showNotification('Error detecting peaks: ' + result.error, 'error');
            }
        }
        // Multi-file mode with matching
        else {
            const tolerance = parseFloat(document.getElementById('peakTolerance').value);

            const response = await fetch('/api/detect-peaks-multi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_ids: appState.selectedFiles,
                    params: params,
                    tolerance: tolerance,
                    auto: autoMode
                })
            });

            const result = await response.json();

            if (result.success) {
                appState.detectedPeaks = result;
                displayMatchedPeakList(result);
                addMatchedPeaksToPlot(result);

                const commonCount = result.match_result.statistics.common_peaks;
                const totalCount = result.match_result.statistics.total_peak_groups;
                const modeText = autoMode ? 'Smart Search' : 'Manual Search';
                showNotification(`${modeText}: Found ${commonCount} matching peaks out of ${totalCount} total`, 'success');
            } else {
                showNotification('Error detecting peaks: ' + result.error, 'error');
            }
        }
    } catch (error) {
        showNotification('Network error: ' + error.message, 'error');
    } finally {
        showLoading(false);
    }
}

function displayPeakList(peaks) {
    const container = document.getElementById('peakList');
    const countSpan = document.getElementById('peakCount');
    const listContainer = document.getElementById('peakListContainer');

    if (!container || !countSpan) return;

    countSpan.textContent = peaks.count;
    listContainer.style.display = 'block';

    container.innerHTML = '';

    if (peaks.count === 0) {
        container.innerHTML = '<p style="color: #666; font-style: italic;">No peaks detected</p>';
        return;
    }

    // Create table
    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '0.875rem';

    // Header
    const thead = document.createElement('thead');
    thead.innerHTML = `
        <tr style="background: #f3f4f6; border-bottom: 2px solid #ddd;">
            <th style="padding: 0.5rem; text-align: left;">#</th>
            <th style="padding: 0.5rem; text-align: right;">2θ (°)</th>
            <th style="padding: 0.5rem; text-align: right;">Intensity</th>
        </tr>
    `;
    table.appendChild(thead);

    // Body
    const tbody = document.createElement('tbody');
    peaks.two_theta_peaks.forEach((theta, idx) => {
        const row = document.createElement('tr');
        row.style.borderBottom = '1px solid #eee';
        row.innerHTML = `
            <td style="padding: 0.5rem;">${idx + 1}</td>
            <td style="padding: 0.5rem; text-align: right;">${theta.toFixed(3)}</td>
            <td style="padding: 0.5rem; text-align: right;">${peaks.intensity_peaks[idx].toFixed(1)}</td>
        `;
        tbody.appendChild(row);
    });
    table.appendChild(tbody);

    container.appendChild(table);
}

function addPeaksToPlot(peaks) {
    const container = document.getElementById('plotContainer');

    if (!appState.currentPlot || peaks.count === 0) return;

    // Get current plot data
    const currentData = container.data;

    // Find max intensity for positioning labels
    const maxIntensity = Math.max(...currentData[0].y);

    // Create annotations for peaks
    const annotations = [];
    peaks.two_theta_peaks.forEach((theta, idx) => {
        // Find corresponding y value
        const xData = currentData[0].x;
        const yData = currentData[0].y;
        const closestIdx = xData.reduce((prev, curr, i) =>
            Math.abs(curr - theta) < Math.abs(xData[prev] - theta) ? i : prev, 0);

        const yValue = yData[closestIdx];

        annotations.push({
            x: theta,
            y: yValue,
            text: `${theta.toFixed(2)}°`,
            showarrow: true,
            arrowhead: 2,
            arrowsize: 1,
            arrowwidth: 1,
            arrowcolor: '#ef4444',
            ax: 0,
            ay: -30,
            font: {
                size: 10,
                color: '#ef4444'
            },
            bgcolor: 'rgba(255,255,255,0.8)',
            bordercolor: '#ef4444',
            borderwidth: 1,
            borderpad: 2
        });
    });

    // Update plot with annotations
    Plotly.relayout(container, {
        annotations: annotations
    });
}

// Display matched peaks across multiple datasets
function displayMatchedPeakList(result) {
    const container = document.getElementById('peakList');
    const countSpan = document.getElementById('peakCount');
    const listContainer = document.getElementById('peakListContainer');

    if (!container || !countSpan) return;

    const matchResult = result.match_result;
    const stats = matchResult.statistics;

    countSpan.textContent = `${stats.common_peaks} common, ${stats.unique_peaks} unique`;
    listContainer.style.display = 'block';

    container.innerHTML = '';

    // Create summary section
    const summary = document.createElement('div');
    summary.style.marginBottom = '1rem';
    summary.style.padding = '0.75rem';
    summary.style.background = '#f9fafb';
    summary.style.borderRadius = '4px';
    summary.style.fontSize = '0.875rem';

    summary.innerHTML = `
        <strong>Peak Matching Summary:</strong><br>
        <div style="margin-top: 0.5rem;">
            <span style="color: #10b981;">●</span> Common Peaks: ${stats.common_peaks}<br>
            <span style="color: #ef4444;">●</span> Unique Peaks: ${stats.unique_peaks}<br>
            Total Peak Groups: ${stats.total_peak_groups}
        </div>
    `;
    container.appendChild(summary);

    // Display common peaks
    if (matchResult.matched_peaks.length > 0) {
        const commonHeader = document.createElement('h5');
        commonHeader.textContent = 'Common Peaks';
        commonHeader.style.marginTop = '1rem';
        commonHeader.style.marginBottom = '0.5rem';
        commonHeader.style.color = '#10b981';
        container.appendChild(commonHeader);

        const commonTable = createMatchedPeakTable(matchResult.matched_peaks, result.datasets_peaks.length);
        container.appendChild(commonTable);
    }

    // Display unique peaks by dataset
    if (Object.keys(matchResult.unique_peaks).length > 0) {
        const uniqueHeader = document.createElement('h5');
        uniqueHeader.textContent = 'Unique Peaks';
        uniqueHeader.style.marginTop = '1rem';
        uniqueHeader.style.marginBottom = '0.5rem';
        uniqueHeader.style.color = '#ef4444';
        container.appendChild(uniqueHeader);

        for (const [fileId, peaks] of Object.entries(matchResult.unique_peaks)) {
            const dataset = result.datasets_peaks.find(d => d.file_id === fileId);
            if (!dataset) continue;

            const datasetLabel = document.createElement('div');
            datasetLabel.textContent = `${dataset.filename} (${peaks.length} peaks)`;
            datasetLabel.style.fontWeight = 'bold';
            datasetLabel.style.marginTop = '0.5rem';
            datasetLabel.style.fontSize = '0.85rem';
            container.appendChild(datasetLabel);

            const uniqueTable = createMatchedPeakTable(peaks, 1, true);
            container.appendChild(uniqueTable);
        }
    }
}

function createMatchedPeakTable(peaks, totalDatasets, isUnique = false) {
    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '0.875rem';
    table.style.marginBottom = '0.5rem';

    // Header
    const thead = document.createElement('thead');
    thead.innerHTML = `
        <tr style="background: #f3f4f6; border-bottom: 2px solid #ddd;">
            <th style="padding: 0.5rem; text-align: left;">2θ (°)</th>
            ${!isUnique ? '<th style="padding: 0.5rem; text-align: center;">In Datasets</th>' : ''}
            <th style="padding: 0.5rem; text-align: left;">Files</th>
        </tr>
    `;
    table.appendChild(thead);

    // Body
    const tbody = document.createElement('tbody');
    peaks.forEach((peak, idx) => {
        const row = document.createElement('tr');
        row.style.borderBottom = '1px solid #eee';

        // Color based on commonality
        const color = getCommonalityColor(peak.dataset_count, totalDatasets);

        row.innerHTML = `
            <td style="padding: 0.5rem; font-weight: bold; color: ${color};">
                ${peak.avg_two_theta.toFixed(3)}
            </td>
            ${!isUnique ? `<td style="padding: 0.5rem; text-align: center;">${peak.dataset_count}/${totalDatasets}</td>` : ''}
            <td style="padding: 0.5rem; font-size: 0.8rem;">
                ${peak.filenames.join(', ')}
            </td>
        `;
        tbody.appendChild(row);
    });
    table.appendChild(tbody);

    return table;
}

function getCommonalityColor(datasetCount, totalDatasets) {
    if (datasetCount === totalDatasets) {
        return '#10b981';  // Green - in all
    } else if (datasetCount >= totalDatasets * 0.75) {
        return '#3b82f6';  // Blue - in most
    } else if (datasetCount >= totalDatasets * 0.5) {
        return '#f59e0b';  // Orange - in half
    } else {
        return '#ef4444';  // Red - in few
    }
}

function addMatchedPeaksToPlot(result) {
    const container = document.getElementById('plotContainer');

    if (!appState.currentPlot || !result.match_result) return;

    const allGroups = result.match_result.all_groups;
    const totalDatasets = result.datasets_peaks.length;

    // Get current plot data
    const currentData = container.data;

    if (!currentData || currentData.length === 0) return;

    // Create annotations for ALL peaks (common and unique)
    const annotations = [];

    allGroups.forEach((peak, idx) => {
        // For each dataset that has this peak, add annotation on corresponding trace
        peak.peaks.forEach(p => {
            // Find which trace this peak belongs to
            const datasetIdx = result.datasets_peaks.findIndex(d => d.file_id === p.file_id);

            if (datasetIdx === -1 || datasetIdx >= currentData.length) return;

            // Find y position on the correct trace
            const xData = currentData[datasetIdx].x;
            const yData = currentData[datasetIdx].y;
            const closestIdx = xData.reduce((prev, curr, i) =>
                Math.abs(curr - p.two_theta) < Math.abs(xData[prev] - p.two_theta) ? i : prev, 0);

            const yValue = yData[closestIdx];

            // Determine color based on peak type
            let labelColor;
            if (peak.dataset_count > 1) {
                // Common peak - use commonality color
                labelColor = getCommonalityColor(peak.dataset_count, totalDatasets);
            } else {
                // Unique peak - use trace color
                labelColor = currentData[datasetIdx].line.color || '#666';
            }

            // Label shows 2θ and dataset count if common
            const label = peak.dataset_count > 1
                ? `${p.two_theta.toFixed(2)}° (${peak.dataset_count})`
                : `${p.two_theta.toFixed(2)}°`;

            annotations.push({
                x: p.two_theta,
                y: yValue,
                text: label,
                showarrow: true,
                arrowhead: 2,
                arrowsize: 1,
                arrowwidth: peak.dataset_count > 1 ? 2 : 1.5,  // Thicker for common peaks
                arrowcolor: labelColor,
                ax: 0,
                ay: -25,
                font: {
                    size: peak.dataset_count > 1 ? 9 : 8,  // Larger for common peaks
                    color: labelColor,
                    weight: peak.dataset_count > 1 ? 'bold' : 'normal'
                },
                bgcolor: 'rgba(255,255,255,0.9)',
                bordercolor: labelColor,
                borderwidth: peak.dataset_count > 1 ? 2 : 1,
                borderpad: 2
            });
        });
    });

    // Update plot with annotations
    Plotly.relayout(container, {
        annotations: annotations
    });
}


// Update toggleFileSelection to show/hide tolerance control
const originalToggleFileSelection = toggleFileSelection;
function toggleFileSelection(fileId) {
    // Call original function
    const checkbox = document.getElementById(`select_${fileId}`);

    if (checkbox.checked) {
        if (!appState.selectedFiles.includes(fileId)) {
            appState.selectedFiles.push(fileId);
        }
    } else {
        appState.selectedFiles = appState.selectedFiles.filter(id => id !== fileId);
    }

    // Show/hide multi-plot mode controls
    const multiPlotMode = document.getElementById('multiPlotMode');
    if (multiPlotMode) {
        multiPlotMode.style.display = appState.selectedFiles.length > 1 ? 'block' : 'none';
    }

    // Show/hide peak matching tolerance
    const peakMatchTolerance = document.getElementById('peakMatchTolerance');
    if (peakMatchTolerance) {
        peakMatchTolerance.style.display = appState.selectedFiles.length > 1 ? 'block' : 'none';
    }
}

// Initialize app on load
document.addEventListener('DOMContentLoaded', function () {
    console.log('XRD Plot Analyzer initialized');
    showNotification('Welcome to XRD Plot Analyzer', 'info');
});
