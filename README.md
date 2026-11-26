# Your Last Day

> *Make every study day count as if it were your last.*

**Your Last Day** is a minimal, Notion-inspired daily study planner, end-of-day evaluator, and analytics tracker built with pure **HTML, CSS, and Vanilla JavaScript**. Plan your daily study tasks by priority and page count, record what you actually accomplished at night, and track your daily, weekly, and monthly consistency through an interactive heatmap and charts.

## Features

- **Two-Step Daily Workflow**
  - **Step 1 — Morning Plan:** Define study tasks, subjects, priority weights (`High 3×`, `Medium 2×`, `Low 1×`), and target amounts (`pages`, `lectures`, `questions`, `chapters`, `minutes`, or `%`).
  - **Step 2 — End-of-Day Review:** Enter exact pages completed, log notes on what you actually did, add a daily reflection, and lock in your daily grade.
- **Weighted Priority & Page-Based Scoring**
  - High-priority tasks count for more of your daily goal percentage (`High = 3×`, `Medium = 2×`, `Low = 1×`).
  - Typing pages completed automatically calculates per-task percentage.
- **Bonus / Unplanned Tasks**
  - Log extra unplanned study sessions for a `+5%` boost each (up to `+20%`) plus full credit toward total pages studied.
- **Full Analytics Dashboard**
  - **KPI Summary Cards:** Today's score, Weekly average (with week-over-week comparison), Monthly average, Consistency streak, and Total pages studied.
  - **Rolling 52-Week Heatmap:** Click any day to inspect its tasks, pages completed, bonus work, and reflection.
  - **Weekly Bar Chart & Monthly Trend Chart:** Custom zero-dependency SVG charts with hover tooltips, 70% target line, and monthly grade distributions (`S / A / B / C / D`).
- **Searchable Study Journal**
  - Search and filter past days by keyword, grade, or month.
- **Offline Storage & JSON Backup**
  - Saves automatically to browser `localStorage`.
  - Export and Import portable `.json` backups (Merge or Replace modes).
  - Built-in **95-Day Study Demo** dataset for instant previewing.
- **Dual Minimalist Palette**
  - Built around **Vanilla Latte (`#F2E5C3`)** and **Dark Teal Green (`#184E4E`)**, with a one-click toggle to invert into Dark Teal Mode.

## Grading Scale

| Grade | Score Range | Evaluation |
| :---: | :---: | :--- |
| **S** | `90% – 100%` | Mastery |
| **A** | `80% – 89%` | Excellent |
| **B** | `65% – 79%` | Solid |
| **C** | `50% – 64%` | Steady |
| **D** | `1% – 49%` | Needs Focus |
| **F** | `0%` | Missed |

*Streaks count consecutive reviewed days with a daily score of `≥ 50%`.*

## Color Palette

| Role | Name | HEX | RGB |
| :--- | :--- | :---: | :---: |
| Canvas (Light) / Ink (Dark) | Vanilla Latte | `#F2E5C3` | `242, 229, 195` |
| Ink & Accent (Light) / Canvas (Dark) | Dark Teal Green | `#184E4E` | `24, 78, 78` |

## Project Structure

    your-last-day/
    ├── index.html
    ├── css/
    │   └── style.css
    ├── js/
    │   ├── storage.js
    │   ├── charts.js
    │   └── app.js
    ├── README.md
    ├── .gitignore
    └── LICENSE

## Running Locally

1. Clone or download this repository:

    git clone https://github.com/YOUR_USERNAME/your-last-day.git

2. Open `index.html` directly in any modern web browser.
3. *(Optional)* Open **Backup & Demo Data** in the sidebar and click **Load 95-Day Study Demo** to explore a full heatmap and dashboard right away.

## Deploying Free on GitHub Pages

1. Push all files to a public repository named `your-last-day`.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then click **Save**.
4. Your live site will launch at `https://YOUR_USERNAME.github.io/your-last-day/`.

## License

Released under the [MIT License](LICENSE).
