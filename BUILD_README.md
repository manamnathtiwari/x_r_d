# XRD Plot Analyzer - Standalone Application

## 📦 Building the Executable

### Prerequisites
- Python 3.8 or higher installed
- Virtual environment set up (venv folder exists)
- All dependencies installed

### Build Steps

1. **Double-click `build_exe.bat`**
   - This will automatically:
     - Activate virtual environment
     - Install PyInstaller
     - Clean previous builds
     - Create the executable

2. **Wait for completion** (5-10 minutes)
   - The script will show progress
   - Final executable will be in `dist/` folder

3. **Test the executable**
   - Navigate to `dist/` folder
   - Double-click `XRD_Plot_Analyzer.exe`
   - Browser should open automatically

## 📤 Distributing to Users

### What to Share
Share the entire **`dist`** folder containing:
- `XRD_Plot_Analyzer.exe` (main executable)
- `_internal/` folder (required dependencies)

### User Instructions
1. Copy the entire `dist` folder to their computer
2. Double-click `XRD_Plot_Analyzer.exe`
3. Browser opens automatically at http://127.0.0.1:5000
4. Start analyzing XRD data!

### Important Notes
- ✅ **No Python installation required** for users
- ✅ **No dependencies to install** - everything is bundled
- ✅ **Works on any Windows PC**
- ⚠️ **Keep all files together** - don't separate exe from _internal folder
- ⚠️ **Antivirus warning** - Some antivirus may flag it (false positive)

## 🔧 Troubleshooting

### Build Fails
- Ensure virtual environment is activated
- Check all dependencies are installed: `pip install -r requirements.txt`
- Delete `build` and `dist` folders and try again

### Executable Won't Run
- Make sure `_internal` folder is in same directory as exe
- Check Windows Defender/Antivirus settings
- Run as Administrator if needed

### Browser Doesn't Open
- Manually open browser and go to: http://127.0.0.1:5000
- Check if port 5000 is available

## 📊 File Size
- Expected size: ~150-250 MB (includes Python + all libraries)
- This is normal for bundled Python applications

## 🎯 Alternative: Simple Batch File (Requires Python)

If you want a smaller distribution that requires Python:

1. Create `run_app.bat`:
```batch
@echo off
start http://127.0.0.1:5000
python app.py
pause
```

2. Share:
   - Entire project folder
   - `requirements.txt`
   - Instructions to run: `pip install -r requirements.txt` then `run_app.bat`

## 📝 Version Information
- Application: XRD Plot Analyzer
- Build Tool: PyInstaller
- Python Version: 3.8+
- Platform: Windows

---

**Created with ❤️ for XRD Data Analysis**
