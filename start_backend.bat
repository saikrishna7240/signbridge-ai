@echo off
cd backend
if not exist node_modules npm install
npx prisma generate
npm run dev
pause
