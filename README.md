# Skin Barrier Predictor

An interactive tool that explores how everyday lifestyle habits may influence skin barrier health. It estimates a skin health score based on factors such as hydration, sleep, sun protection, stress, sugar consumption, and skincare routine.

The predictor provides educational insights and personalized suggestions to encourage healthier skincare habits. It is not a medical diagnosis.

## Features

- Interactive lifestyle and skincare input sliders
- Real-time skin barrier score calculation
- Support for decimal inputs
- Personalized recommendations based on user inputs
- Visual score breakdown and charts
- Skin barrier health educational illustrations
- Dataset preview

## Running Locally

1. Clone this repository.
2. Open the project folder in your terminal.
3. Run:

   ```bash
   python -m http.server 8000
   ```

4. Open `http://localhost:8000` in your browser.

A local HTTP server is required for the dataset preview to work correctly.

## Project Structure

- `index.html` – Main application
- `css/styles.css` – Styling and responsive layout
- `js/app.js` – Application logic and score calculation
- `assets/` – Educational illustrations
- `skin_barrier_dataset.csv` – Dataset
- `generate_skin_dataset.py` – Dataset generation script

## Scoring Model

The predictor uses a weighted scoring model based on six lifestyle factors:

```text
Score = 30 + Water + 3(Sleep) + 2(SPF)
        - 3(Stress) - 3(Sugar) + 2(Routine)
```

The final score is rounded and limited to a range of 0–100.

| Score | Category |
|---|---|
| 75–100 | Strong |
| 55–74 | Room to Improve |
| 0–54 | Under Strain |

## Limitations

The scoring model is based on a simulated dataset and estimated factor weights. It has not been clinically validated. The predictor is intended for educational purposes only and should not replace professional medical advice.