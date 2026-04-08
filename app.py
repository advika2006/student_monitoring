from flask import Flask, render_template, request, redirect, url_for, session, flash
import sqlite3

app = Flask(__name__)
app.secret_key = "student_monitoring_secret_key"

DATABASE = 'students.db'

def init_db():
    conn = sqlite3.connect(DATABASE)
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS students (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT UNIQUE NOT NULL)''')
    
    c.execute('''CREATE TABLE IF NOT EXISTS progress (
                    student_id INTEGER,
                    step_id INTEGER,
                    completed BOOLEAN DEFAULT 0,
                    PRIMARY KEY(student_id, step_id))''')
    conn.commit()
    conn.close()

STEPS = [
    "Step 1: Project Planning & Understanding",
    "Step 2: Requirement Gathering",
    "Step 3: System Design",
    "Step 4: Development - Core Features",
    "Step 5: Coding & Implementation",
    "Step 6: Testing & Debugging",
    "Step 7: Documentation",
    "Step 8: Final Presentation & Submission"
]

init_db()

@app.route('/')
def index():
    return redirect(url_for('login'))

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        name = request.form.get('name', '').strip().title()
        if not name:
            flash("Please enter your name")
            return redirect(url_for('login'))
        
        conn = sqlite3.connect(DATABASE)
        c = conn.cursor()
        c.execute("INSERT OR IGNORE INTO students (name) VALUES (?)", (name,))
        conn.commit()
        c.execute("SELECT id FROM students WHERE name=?", (name,))
        student_id = c.fetchone()[0]
        conn.close()

        session['user'] = name
        session['user_id'] = student_id
        session['role'] = 'student'
        return redirect(url_for('student_dashboard'))
    
    return render_template('login.html')

@app.route('/admin', methods=['GET', 'POST'])
def admin_login():
    if request.method == 'POST':
        if request.form.get('password') == "admin123":
            session['user'] = "Admin"
            session['role'] = 'admin'
            return redirect(url_for('admin_dashboard'))
        flash("Incorrect password! Try again.")
    return render_template('login.html', is_admin=True)

@app.route('/student_dashboard')
def student_dashboard():
    if session.get('role') != 'student':
        return redirect(url_for('login'))
    
    student_id = session['user_id']
    conn = sqlite3.connect(DATABASE)
    c = conn.cursor()
    c.execute("SELECT step_id, completed FROM progress WHERE student_id=?", (student_id,))
    progress = dict(c.fetchall())
    
    steps_with_status = []
    for i, step in enumerate(STEPS):
        completed = progress.get(i, False)
        # Lock next steps if previous is not completed
        can_mark = all(progress.get(j, False) for j in range(i))
        steps_with_status.append((i, step, completed, can_mark))
    
    completed_count = sum(1 for _, _, comp, _ in steps_with_status if comp)
    progress_percent = int((completed_count / len(STEPS)) * 100)
    current_step = next((i+1 for i, _, comp, _ in steps_with_status if not comp), len(STEPS))
    
    conn.close()
    return render_template('student_dashboard.html', 
                         name=session['user'], 
                         steps=steps_with_status,
                         progress_percent=progress_percent,
                         current_step=current_step)

@app.route('/update_progress', methods=['POST'])
def update_progress():
    if session.get('role') != 'student':
        return redirect(url_for('login'))
    
    student_id = session['user_id']
    step_id = int(request.form.get('step_id'))
    
    # Check if previous steps are completed
    conn = sqlite3.connect(DATABASE)
    c = conn.cursor()
    c.execute("SELECT completed FROM progress WHERE student_id=? AND step_id < ?", (student_id, step_id))
    previous = c.fetchall()
    if len(previous) < step_id and any(not p[0] for p in previous):
        conn.close()
        flash("Please complete previous steps first!")
        return redirect(url_for('student_dashboard'))
    
    completed = request.form.get('completed') == '1'
    
    c.execute("INSERT OR REPLACE INTO progress (student_id, step_id, completed) VALUES (?, ?, ?)",
              (student_id, step_id, completed))
    conn.commit()
    conn.close()
    
    return redirect(url_for('student_dashboard'))

@app.route('/admin_dashboard')
def admin_dashboard():
    if session.get('role') != 'admin':
        return redirect(url_for('admin_login'))
    
    conn = sqlite3.connect(DATABASE)
    c = conn.cursor()
    c.execute("""
        SELECT s.id, s.name, 
               COUNT(CASE WHEN p.completed=1 THEN 1 END) as completed_count,
               GROUP_CONCAT(CASE WHEN p.completed=0 THEN (p.step_id+1) END, ', ') as stuck_steps
        FROM students s
        LEFT JOIN progress p ON s.id = p.student_id
        GROUP BY s.id, s.name
        ORDER BY s.name
    """)
    students_data = c.fetchall()
    conn.close()
    
    return render_template('admin_dashboard.html', students=students_data, total_steps=len(STEPS))

@app.route('/reset/<int:student_id>')
def reset_student(student_id):
    if session.get('role') != 'admin':
        return redirect(url_for('admin_login'))
    
    conn = sqlite3.connect(DATABASE)
    c = conn.cursor()
    c.execute("DELETE FROM progress WHERE student_id=?", (student_id,))
    conn.commit()
    conn.close()
    flash("Student progress has been reset.")
    return redirect(url_for('admin_dashboard'))

@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))

if __name__ == '__main__':
    app.run(debug=True)