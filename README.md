# EchoWalk Pro

A full-stack web application built with **Next.js**, **FastAPI**, **MongoDB**, and **Prisma**.

## Live Demo
- **Frontend (Vercel):** [https://echo-walk-slem.vercel.app](https://echo-walk-slem.vercel.app)

## Tech Stack
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, Framer Motion
- **Backend:** Python (FastAPI), Uvicorn
- **Database:** MongoDB with Prisma ORM (v6)
- **Deployment:** Vercel (Frontend) & Render (Backend)

## Getting Started

### Frontend
1. Install dependencies:
   ```bash
   npm install
   ```
2. Generate the Prisma client and run the development server:
   ```bash
   npx prisma generate
   npm run dev
   ```
3. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Backend
1. Install Python dependencies (Python 3.11+ recommended):
   ```bash
   pip install -r requirements.txt
   ```
2. Start the FastAPI server:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
