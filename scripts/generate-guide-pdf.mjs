import fs from 'node:fs'
import path from 'node:path'
import { jsPDF } from 'jspdf'

const output = path.resolve('public/kairo-user-guide.pdf')
const validationImage = path.resolve('docs/validation-error.png')
const completedImage = path.resolve('docs/completed-run.png')
const doc = new jsPDF({ unit: 'pt', format: 'a4' })

doc.setFont('helvetica', 'bold')
doc.setFontSize(22)
doc.text('Kairo CPU Scheduling Simulator', 40, 48)

doc.setFont('helvetica', 'normal')
doc.setFontSize(11)
const intro = [
  'Launch the simulator with npm ci and npm run dev.',
  'Set 1 to 10 processes, then enter a whole-number arrival time (0 or more),',
  'burst time (1 or more), and priority (1 or more).',
  'Select FCFS, SJF, SRTF, non-preemptive Priority, Round Robin, or',
  'preemptive Priority. Round Robin also requires a positive time quantum.',
  'Run the workload, read the Gantt chart and results table, then use',
  'Reset to restore the default SRTF workload.',
]
intro.forEach((line, index) => doc.text(line, 40, 78 + index * 18))

doc.setFont('helvetica', 'bold')
doc.text('Scheduling rules', 40, 205)
doc.setFont('helvetica', 'normal')
const rules = [
  'Idle appears whenever no process has arrived or is ready.',
  'Turnaround = completion time - arrival time.',
  'Waiting = turnaround time - burst time.',
  'Response = first CPU time - arrival time.',
  'The displayed averages are rounded to exactly two decimal places.',
]
rules.forEach((line, index) => doc.text(line, 40, 225 + index * 18))

function addImage(imagePath, title, y) {
  if (!fs.existsSync(imagePath)) return
  doc.setFont('helvetica', 'bold')
  doc.text(title, 40, y)
  const data = fs.readFileSync(imagePath).toString('base64')
  doc.addImage(`data:image/png;base64,${data}`, 'PNG', 40, y + 12, 515, 285)
}

doc.addPage()
addImage(validationImage, 'Validation screenshot: P2 Burst = 0', 40)
doc.addPage()
addImage(completedImage, 'Completed SRTF run: Idle blocks and averages', 40)

doc.save(output)
