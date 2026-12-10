import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

type TaskStatus = 'Pending' | 'In Progress' | 'Completed';
type TaskPriority = 'Low' | 'Medium' | 'High';
interface Task { id: number; title: string; description: string | null; priority: TaskPriority; status: TaskStatus; dueDate: string | null; createdAt: string; }
interface ApiResponse<T> { success: boolean; data: T; message?: string; }

@Component({
  selector: 'app-dashboard', standalone: true, imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.component.html', styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  private auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = environment.apiUrl + '/tasks';
  currentUser = this.auth.currentUser;
  activeView: 'dashboard' | 'tasks' = 'dashboard';
  showTaskForm = false;
  tasks: Task[] = [];
  loading = false; saving = false; error = ''; notice = ''; search = '';
  summarizing = false; summaryError = ''; aiSummary = ''; summaryTaskCount = 0;
  filter: 'All' | TaskStatus = 'All';
  editingId: number | null = null;
  form = this.emptyForm();

  ngOnInit(): void {
    this.auth.getCurrentUser().subscribe({ next: () => this.loadTasks(), error: () => this.loadTasks() });
  }
  private emptyForm() { return { title: '', description: '', priority: 'Medium' as TaskPriority, status: 'Pending' as TaskStatus, dueDate: '' }; }
  showOverview(): void { this.activeView = 'dashboard'; this.showTaskForm = false; }
  showTasks(): void { this.activeView = 'tasks'; this.loadTasks(); }
  openNewTask(): void { this.activeView = 'tasks'; this.editingId = null; this.form = this.emptyForm(); this.showTaskForm = true; this.error = ''; this.notice = ''; }
  closeTaskForm(): void { this.showTaskForm = false; this.editingId = null; this.form = this.emptyForm(); }

  summarizeTasks(): void {
    this.summarizing = true; this.summaryError = ''; this.aiSummary = '';
    this.http.post<ApiResponse<{ summary: string; taskCount: number; model: string }>>(`${this.apiUrl}/summary`, {
      status: this.filter, search: this.search.trim()
    }).subscribe({
      next: r => { this.aiSummary = r.data.summary; this.summaryTaskCount = r.data.taskCount; this.summarizing = false; },
      error: e => { this.summaryError = e.error?.error?.message || 'Unable to generate an AI summary. Please try again.'; this.summarizing = false; }
    });
  }
  dismissSummary(): void { this.aiSummary = ''; this.summaryError = ''; }

  loadTasks(): void {
    this.loading = true; this.error = '';
    this.http.get<ApiResponse<Task[]>>(this.apiUrl).subscribe({
      next: r => { this.tasks = Array.isArray(r.data) ? r.data : []; this.loading = false; },
      error: e => { this.error = e.error?.error?.message || 'Unable to load tasks. Please try again.'; this.loading = false; }
    });
  }
  get visibleTasks(): Task[] {
    const q = this.search.trim().toLowerCase();
    return this.tasks.filter(t => (this.filter === 'All' || t.status === this.filter) && (!q || t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q)));
  }
  count(status: TaskStatus): number { return this.tasks.filter(t => t.status === status).length; }

  submitTask(): void {
    if (!this.form.title.trim()) { this.error = 'Please enter a task title.'; return; }
    this.saving = true; this.error = ''; this.notice = '';
    const payload = { ...this.form, title: this.form.title.trim(), dueDate: this.form.dueDate || null };
    const request = this.editingId ? this.http.put<ApiResponse<Task>>(`${this.apiUrl}/${this.editingId}`, payload) : this.http.post<ApiResponse<Task>>(this.apiUrl, payload);
    request.subscribe({
      next: r => {
        if (this.editingId) this.tasks = this.tasks.map(t => t.id === r.data.id ? r.data : t);
        else this.tasks = [r.data, ...this.tasks];
        this.notice = this.editingId ? 'Task updated successfully.' : 'Task created successfully.';
        this.showTaskForm = false; this.editingId = null; this.form = this.emptyForm(); this.saving = false;
      },
      error: e => { this.error = e.error?.error?.message || 'Unable to save task.'; this.saving = false; }
    });
  }
  editTask(task: Task): void {
    this.editingId = task.id; this.form = { title: task.title, description: task.description || '', priority: task.priority, status: task.status, dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '' };
    this.showTaskForm = true; this.activeView = 'tasks'; this.notice = ''; this.error = ''; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  updateStatus(task: Task, status: TaskStatus): void {
    this.http.put<ApiResponse<Task>>(`${this.apiUrl}/${task.id}`, { status }).subscribe({
      next: r => { this.tasks = this.tasks.map(t => t.id === task.id ? r.data : t); this.notice = 'Task status updated.'; },
      error: e => this.error = e.error?.error?.message || 'Unable to update task status.'
    });
  }
  deleteTask(task: Task): void {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    this.http.delete(`${this.apiUrl}/${task.id}`).subscribe({
      next: () => { this.tasks = this.tasks.filter(t => t.id !== task.id); this.notice = 'Task deleted.'; },
      error: e => this.error = e.error?.error?.message || 'Unable to delete task.'
    });
  }
  openAdminUsers(): void { this.router.navigate(['/admin/users']); }
  logout(): void { this.auth.logout(); }
}
