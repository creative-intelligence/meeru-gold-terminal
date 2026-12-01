# 🚀 Complete Deployment Guide: Meiraj Institutional Gold Terminal (M-IGOS)

Deploy your complete TradingView-powered Meiraj Intelligence Web App to the cloud so you and your community can access it from any phone, laptop, or desktop worldwide!

---

## 🌟 Option 1: Deploy on Railway (Fastest & Easiest - Recommended)

[Railway.app](https://railway.app) allows you to deploy both the Python FastAPI backend and the React frontend in under 5 minutes with free automatic HTTPS SSL!

### Step 1: Push Project to GitHub
1. Create a new GitHub repository: `meiraj-gold-terminal`.
2. Push your `meiraj_gold_terminal` folder:
   ```bash
   cd "D:\Meeru Trades\meiraj_gold_terminal"
   git init
   git add .
   git commit -m "Initial commit of Meiraj Gold Terminal v2.0"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/meiraj-gold-terminal.git
   git push -u origin main
   ```

### Step 2: Deploy on Railway
1. Go to [Railway.app](https://railway.app) and sign in with GitHub.
2. Click **"New Project"** $\rightarrow$ **"Deploy from GitHub repo"** $\rightarrow$ Select `meiraj-gold-terminal`.
3. Railway will automatically detect the `docker-compose.yml` or you can deploy backend and frontend as two microservices:
   * **Backend Service:** Root Directory = `/backend`. Port = `8080`.
   * **Frontend Service:** Root Directory = `/frontend`. Build command = `npm run build`, output directory = `dist`.
4. Railway will give you a public live URL (e.g. `https://meiraj-gold.up.railway.app`).

---

## ⚡ Option 2: Deploy Frontend on Vercel + Backend on Render

### Step 1: Deploy Frontend on Vercel (Free)
1. Go to [Vercel.com](https://vercel.com) and click **"Add New Project"**.
2. Import the GitHub repository.
3. Set **Root Directory** to `frontend`.
4. Click **Deploy**. Vercel will instantly generate a live URL (e.g. `https://meiraj-gold.vercel.app`).

### Step 2: Deploy Backend on Render (Free)
1. Go to [Render.com](https://render.com) and click **"New Web Service"**.
2. Select your repository. Set **Root Directory** to `backend`.
3. Environment = `Python 3`. Build Command = `pip install -r requirements.txt`. Start Command = `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

---

## 🖥️ Option 3: Deploy on Any VPS / Dedicated Server (Docker)

If you have an Ubuntu VPS (DigitalOcean, AWS, Linode, Hetzner):
1. Install Docker & Docker Compose:
   ```bash
   sudo apt update && sudo apt install -y docker.io docker-compose
   ```
2. Clone your repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/meiraj-gold-terminal.git
   cd meiraj-gold-terminal
   ```
3. Run with Docker Compose:
   ```bash
   docker-compose up -d --build
   ```
4. Access your live terminal at `http://YOUR_SERVER_IP:3000`!

---

## 💻 Option 4: Run Locally on Your PC (Right Now!)

### Terminal 1: Start Backend (FastAPI)
```powershell
cd "d:\Meeru Trades\meiraj_gold_terminal\backend"
$env:PYTHONPATH="."
& "d:\Meeru Trades\smcscope\backend\.venv\Scripts\python.exe" -m uvicorn app.main:app --port 8080 --reload
```
API Documentation will be live at: **`http://localhost:8080/docs`**

### Terminal 2: Start Frontend (React + Vite)
```powershell
cd "d:\Meeru Trades\meiraj_gold_terminal\frontend"
npm.cmd run dev
```
Open in Browser: **`http://localhost:5173`** (or your local IP for mobile access!)

---

## 📱 How to Use as a Mobile App (PWA Feature)

1. Open your deployed URL on your phone's browser (Safari on iPhone, Chrome on Android).
2. Tap the browser share/menu icon:
   * **On iPhone:** Tap **"Add to Home Screen"**.
   * **On Android:** Tap **"Install App"** or **"Add to Home Screen"**.
3. The **Meiraj Institutional Gold Terminal** will now appear as an app icon on your phone's home screen and open in full-screen standalone mode without any browser URL bars!
