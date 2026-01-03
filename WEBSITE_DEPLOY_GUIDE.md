# 🌐 How to Deploy Your App for FREE (Render.com)

This guide will help you put your **XRD Plot Analyzer** on the internet so anyone can use it without installing anything.

## **Prerequisites**
1. A **GitHub** account (free).
2. A **Render** account (free).

---

## **Step 1: Put Your Code on GitHub**

1. Go to [GitHub.com](https://github.com) and create a **New Repository**.
   - Name it `xrd-plot-analyzer`.
   - Select **Public** or **Private** (Private is fine).
   - Click **Create repository**.

2. Upload your files to this repository.
   - If using the desktop, you can drag and drop your project folder (excluding `venv`, `__pycache__`, `dist`, `build`).
   - Or specifically upload these folders/files:
     - `modules/`
     - `static/`
     - `templates/`
     - `app.py`
     - `requirements.txt`
     - `Procfile`
     - `runtime.txt` (if created)

---

## **Step 2: Deploy on Render**

1. Go to [dashboard.render.com](https://dashboard.render.com/) and log in/sign up.
2. Click **New +** button and select **Web Service**.
3. Connect your **GitHub** account and select the `xrd-plot-analyzer` repository.
4. Render will detect the configuration. Ensure these settings:
   - **Name**: `xrd-analyzer` (or whatever you like)
   - **Region**: Closest to you (e.g., Singapore, Frankfurt)
   - **Branch**: `main` (or master)
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `gunicorn app:app` (Render usually detects this from the Procfile automatically)
   - **Instance Type**: **Free**

5. Click **Create Web Service**.

---

## **Step 3: Wait & Launch**

1. Render will start building your app. It takes about 2-3 minutes.
2. Once you see "Live" or a green checkmark, your app is online!
3. You will get a URL like: `https://xrd-analyzer.onrender.com`.
4. Share this link with anyone!

---

## **⚠️ Important Note for Free Hosting**

Since this is running on a **Free Tier**:
1. **Sleep Mode**: If no one uses the site for 15 minutes, it "goes to sleep". The next person who opens it might have to wait 30-60 seconds for it to wake up.
2. **Session Data**: Your app stores uploaded files in **memory**. If the server restarts or sleeps, the uploaded files are cleared. This is actually **good** for privacy, but means users must finish their session in one go.

---

## **Troubleshooting**

- **Build Failed?** Check the "Logs" tab in Render. It usually tells you if a library is missing.
- **"Internal Server Error"?** Check "Logs".
- **Exports Fail?** The camera icon export works 100% on the client side, so it will work perfectly on the web too!
