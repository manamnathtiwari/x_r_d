# XRD Plot Analyzer - Quick Start Guide

## How to Run

### Option 1: Double-click start.bat
Simply double-click `start.bat` and the application will start automatically.

### Option 2: Manual start
```bash
# Activate virtual environment
venv\Scripts\activate

# Run the application
python app.py
```

The application will be available at: **http://localhost:5000**

## How to Use

### Step 1: Upload Files
1. Click "Upload ASC Files" and select one or multiple .asc files
2. Click "Upload RTF Files" and select your peak reference .rtf files
3. Click the upload buttons to process the files

### Step 2: Visualize Data
1. Check the boxes next to ASC files you want to visualize
2. Optionally check "Show Combined Plot" to see averaged data
3. Click "Update Visualization"

### Step 3: Baseline Subtraction (Optional)
1. Select baseline method:
   - **ALS Method**: Advanced asymmetric least squares (recommended)
   - **Simple Method**: Local minimum subtraction
2. Adjust parameters as needed
3. Enable smoothing if desired
4. Click "Apply Baseline Correction"

### Step 4: Match & Label Peaks
1. Select the ASC file you want to label
2. Select the corresponding RTF file with peak references
3. Set intensity threshold (only peaks above this % will be labeled)
4. Set group tolerance (peaks within this range are grouped)
5. Click "Match & Label Peaks"

### Step 5: Edit Plot (Origin-Level Control)
1. **Toggle Peak Visibility**: Click individual peaks in the "Peak Visibility" section
2. **Edit Mode**: Click "Enable Edit Mode" to drag and reposition labels
3. **Adjust Settings**: Modify axes, colors, fonts, line widths in "Plot Settings"
4. **Zoom/Pan**: Use Plotly controls (hover over plot to see toolbar)

### Step 6: Export
1. Click "Export Plot"
2. Choose format (PNG, SVG, PDF)
3. Set dimensions and DPI
4. Download high-quality publication-ready image

## Features

✅ **Multiple ASC file support** - Load and compare multiple datasets
✅ **Automatic peak labeling** - From RTF reference files
✅ **ALS baseline subtraction** - Professional background removal
✅ **Interactive editing** - Drag labels, zoom, pan like Origin software
✅ **Peak visibility control** - Show/hide individual peaks
✅ **Publication-ready export** - High DPI PNG, SVG, PDF
✅ **Customizable styling** - Fonts, colors, line widths, axes

## Tips

- Use **ALS baseline subtraction** with lambda=1e6 for best results
- Enable **Edit Mode** to manually adjust peak label positions
- Set **intensity threshold** to 8-10% to show only significant peaks
- Use **group tolerance** 0.3° to combine nearby peaks
- Export at **300 DPI** for publications

## Troubleshooting

**Plot not showing?**
- Make sure you've uploaded files and clicked "Update Visualization"

**Peaks not appearing?**
- Check that you've clicked "Match & Label Peaks"
- Lower the intensity threshold

**Can't edit labels?**
- Click "Enable Edit Mode" button first

**Export quality poor?**
- Increase DPI to 300 or 600
- Increase width/height dimensions
