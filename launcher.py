"""
ECMT XRD Plot Analyzer - Desktop Application Launcher
Automatically opens the application in the default browser
"""

import sys
import os
import webbrowser
import time
import threading
from app import app

def open_browser():
    """Open the browser after a short delay"""
    time.sleep(1.5)  # Wait for Flask to start
    webbrowser.open('http://127.0.0.1:5000')

if __name__ == '__main__':
    # Set up paths for PyInstaller
    if getattr(sys, 'frozen', False):
        # Running as compiled executable
        application_path = sys._MEIPASS
        os.chdir(application_path)
    
    print("=" * 60)
    print("  ECMT XRD Plot Analyzer - Professional XRD Data Analysis")
    print("=" * 60)
    print("\nStarting application...")
    print("Opening browser at http://127.0.0.1:5000")
    print("\nPress Ctrl+C to stop the application")
    print("=" * 60)
    
    # Start browser in a separate thread
    threading.Thread(target=open_browser, daemon=True).start()
    
    # Run Flask app
    try:
        app.run(host='127.0.0.1', port=5000, debug=False, use_reloader=False)
    except KeyboardInterrupt:
        print("\n\nApplication stopped. Thank you for using ECMT XRD Plot Analyzer!")
        sys.exit(0)
