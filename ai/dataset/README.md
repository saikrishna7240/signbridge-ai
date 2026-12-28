Place training CSV files here, or generate them with:

python collect_data.py --label HELLO --samples 300

Each CSV contains:
label + 63 normalized hand-landmark features.

Recommended first classes:
HELLO, THANK_YOU, YES, NO, HELP, STOP, PLEASE, SORRY, WATER, FOOD

For higher-quality research results, use a properly licensed ISL dataset and create a reproducible train/test split by signer where possible.
