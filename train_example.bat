@echo off
cd ai
python collect_data.py --label HELLO --samples 300
python collect_data.py --label YES --samples 300
python collect_data.py --label NO --samples 300
python train_model.py
pause
