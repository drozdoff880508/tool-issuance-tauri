import { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { invoke } from '@tauri-apps/api/core';
import {
  Wrench, Users, Package, ClipboardList, BarChart3, LogOut,
  ChevronRight, Search, Plus, Edit, QrCode, Printer, Trash2, ArrowRightLeft, Check
} from 'lucide-react';

// ================== Типы ==================
interface Session {
  user_id: string;
  username: string;
  role: string;
  name: string;
}

interface Employee {
  id: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  personnel_number: string;
  department: string | null;
  qr_code: string;
  is_active: boolean;
}

interface EmployeeWithIssuances extends Employee {
  issuances: IssuanceWithTool[];
}

interface ToolCategory {
  id: string;
  name: string;
  description: string | null;
}

interface Tool {
  id: string;
  name: string;
  inventory_number: string;
  category_id: string;
  qr_code: string;
  status: string;
  quantity: number;
  notes: string | null;
}

interface ToolWithCategory extends Tool {
  category: ToolCategory | null;
  issued_quantity: number;
  available_quantity: number;
  issuances: IssuanceWithEmployee[];
}

interface Issuance {
  id: string;
  tool_id: string;
  employee_id: string;
  quantity: number;
  issued_at: string;
  expected_return_date: string | null;
  returned_at: string | null;
  notes: string | null;
  is_overdue: boolean;
}

interface IssuanceWithEmployee extends Issuance {
  employee: Employee | null;
  tool: ToolWithCategory | null;
}

interface IssuanceWithTool extends Issuance {
  tool: ToolWithCategory | null;
}

// ================== Контекст авторизации ==================
const AuthContext = createContext<{
  session: Session | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
} | null>(null);

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    invoke<Session | null>('get_session')
      .then(s => setSession(s))
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const s = await invoke<Session>('login', { username, password });
    setSession(s);
  };

  const logout = async () => {
    await invoke('logout');
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ session, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// ================== Страница входа ==================
function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100">
      <div className="card p-8 w-full max-w-md">
        <div className="flex items-center gap-3 mb-6">
          <Wrench className="w-10 h-10 text-blue-600" />
          <h1 className="text-2xl font-bold">Система выдачи инструмента</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Логин</label>
            <input
              type="text"
              className="input"
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Пароль</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? 'Вход...' : 'Войти'}
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-500 text-center">
          admin / admin123 или storekeeper / store123
        </p>
      </div>
    </div>
  );
}

// ================== Layout ==================
function Layout({ children }: { children: React.ReactNode }) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = session?.role === 'ADMIN' ? [
    { path: '/', label: 'Обзор', icon: BarChart3 },
    { path: '/employees', label: 'Сотрудники', icon: Users },
    { path: '/tools', label: 'Инструмент', icon: Package },
    { path: '/issuances', label: 'Выдачи', icon: ClipboardList },
  ] : [
    { path: '/terminal', label: 'Терминал', icon: Wrench },
  ];

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-56 bg-slate-800 text-white flex flex-col">
        <div className="p-4 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <Wrench className="w-6 h-6" />
            <span className="font-bold">Выдача инструмента</span>
          </div>
        </div>

        <nav className="flex-1 p-2">
          {menuItems.map(item => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg mb-1 transition-colors ${
                location.pathname === item.path
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <div className="text-sm text-slate-400 mb-2">{session?.name}</div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-slate-300 hover:bg-slate-700 rounded-lg"
          >
            <LogOut className="w-5 h-5" />
            Выход
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 p-6 overflow-auto">
        {children}
      </main>
    </div>
  );
}

// ================== Страница обзора ==================
function DashboardPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    invoke('get_stats').then(setStats).catch(console.error);
  }, []);

  if (!stats) return <div>Загрузка...</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Обзор</h1>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card p-4">
          <div className="text-sm text-slate-500">Сотрудники</div>
          <div className="text-3xl font-bold">{stats.active_employees}</div>
          <div className="text-sm text-slate-400">из {stats.total_employees}</div>
        </div>
        <div className="card p-4">
          <div className="text-sm text-slate-500">Инструмент на складе</div>
          <div className="text-3xl font-bold text-green-600">{stats.available_tools}</div>
          <div className="text-sm text-slate-400">из {stats.total_tools}</div>
        </div>
        <div className="card p-4">
          <div className="text-sm text-slate-500">Выдано</div>
          <div className="text-3xl font-bold text-yellow-600">{stats.issued_tools}</div>
          <div className="text-sm text-slate-400">активных выдач</div>
        </div>
        <div className="card p-4">
          <div className="text-sm text-slate-500">Просрочено</div>
          <div className="text-3xl font-bold text-red-600">{stats.overdue_issuances}</div>
          <div className="text-sm text-slate-400">требует внимания</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div className="card p-4">
          <h2 className="font-bold mb-4">Быстрые действия</h2>
          <div className="space-y-2">
            <a href="/employees" className="block p-3 border rounded-lg hover:bg-slate-50">
              <div className="font-medium">Управление сотрудниками</div>
              <div className="text-sm text-slate-500">Добавить, редактировать, печать QR-кодов</div>
            </a>
            <a href="/tools" className="block p-3 border rounded-lg hover:bg-slate-50">
              <div className="font-medium">Управление инструментом</div>
              <div className="text-sm text-slate-500">Добавить, редактировать, списание</div>
            </a>
            <a href="/issuances" className="block p-3 border rounded-lg hover:bg-slate-50">
              <div className="font-medium">История выдач</div>
              <div className="text-sm text-slate-500">Просмотр всех операций</div>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ================== Страница сотрудников ==================
function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [form, setForm] = useState({
    last_name: '',
    first_name: '',
    middle_name: '',
    personnel_number: '',
    department: '',
  });

  const fetchEmployees = async () => {
    try {
      const data = await invoke<Employee[]>('get_employees');
      setEmployees(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const openCreate = () => {
    setEditEmployee(null);
    setForm({ last_name: '', first_name: '', middle_name: '', personnel_number: '', department: '' });
    setDialogOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditEmployee(emp);
    setForm({
      last_name: emp.last_name,
      first_name: emp.first_name,
      middle_name: emp.middle_name || '',
      personnel_number: emp.personnel_number,
      department: emp.department || '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editEmployee) {
        await invoke('update_employee', {
          id: editEmployee.id,
          lastName: form.last_name,
          firstName: form.first_name,
          middleName: form.middle_name || null,
          personnelNumber: form.personnel_number,
          department: form.department || null,
          isActive: true,
        });
      } else {
        await invoke('create_employee', {
          lastName: form.last_name,
          firstName: form.first_name,
          middleName: form.middle_name || null,
          personnelNumber: form.personnel_number,
          department: form.department || null,
        });
      }
      setDialogOpen(false);
      fetchEmployees();
    } catch (err) {
      alert(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить сотрудника?')) return;
    try {
      await invoke('delete_employee', { id });
      fetchEmployees();
    } catch (err) {
      alert(err);
    }
  };

  const filtered = employees.filter(e =>
    e.last_name.toLowerCase().includes(search.toLowerCase()) ||
    e.first_name.toLowerCase().includes(search.toLowerCase()) ||
    e.personnel_number.includes(search)
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Сотрудники</h1>
        <button onClick={openCreate} className="btn btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Добавить
        </button>
      </div>

      <div className="card p-4 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            className="input pl-10"
            placeholder="Поиск..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left p-3">ФИО</th>
              <th className="text-left p-3">Таб. номер</th>
              <th className="text-left p-3">Цех/отдел</th>
              <th className="text-left p-3">Статус</th>
              <th className="text-right p-3">Действия</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(emp => (
              <tr key={emp.id} className="border-t hover:bg-slate-50">
                <td className="p-3">{emp.last_name} {emp.first_name} {emp.middle_name || ''}</td>
                <td className="p-3">{emp.personnel_number}</td>
                <td className="p-3">{emp.department || '-'}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded text-sm ${emp.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {emp.is_active ? 'Активен' : 'Неактивен'}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <button onClick={() => openEdit(emp)} className="p-2 hover:bg-slate-100 rounded">
                    <Edit className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(emp.id)} className="p-2 hover:bg-slate-100 rounded text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dialog */}
      {dialogOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              {editEmployee ? 'Редактировать' : 'Добавить сотрудника'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Фамилия *</label>
                <input className="input" value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Имя *</label>
                <input className="input" value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Отчество</label>
                <input className="input" value={form.middle_name} onChange={e => setForm({ ...form, middle_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Табельный номер *</label>
                <input className="input" value={form.personnel_number} onChange={e => setForm({ ...form, personnel_number: e.target.value })} required />
              </div>
              <div>
                <label className="label">Цех/отдел</label>
                <input className="input" value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} />
              </div>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setDialogOpen(false)} className="btn btn-secondary">Отмена</button>
                <button type="submit" className="btn btn-primary">Сохранить</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ================== Страница инструментов ==================
function ToolsPage() {
  const [tools, setTools] = useState<ToolWithCategory[]>([]);
  const [categories, setCategories] = useState<ToolCategory[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTool, setEditTool] = useState<ToolWithCategory | null>(null);
  const [form, setForm] = useState({
    name: '',
    inventory_number: '',
    category_id: '',
    quantity: 1,
    notes: '',
  });

  const fetchData = async () => {
    try {
      const [toolsData, categoriesData] = await Promise.all([
        invoke<ToolWithCategory[]>('get_tools', { search: search || null, status: statusFilter !== 'all' ? statusFilter : null }),
        invoke<ToolCategory[]>('get_categories'),
      ]);
      setTools(toolsData);
      setCategories(categoriesData);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchData();
  }, [search, statusFilter]);

  const openCreate = () => {
    setEditTool(null);
    setForm({
      name: '',
      inventory_number: '',
      category_id: categories[0]?.id || '',
      quantity: 1,
      notes: '',
    });
    setDialogOpen(true);
  };

  const openEdit = (tool: ToolWithCategory) => {
    setEditTool(tool);
    setForm({
      name: tool.name,
      inventory_number: tool.inventory_number,
      category_id: tool.category_id,
      quantity: tool.quantity,
      notes: tool.notes || '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editTool) {
        await invoke('update_tool', {
          id: editTool.id,
          name: form.name,
          inventoryNumber: form.inventory_number,
          categoryId: form.category_id,
          quantity: form.quantity,
          notes: form.notes || null,
        });
      } else {
        await invoke('create_tool', {
          name: form.name,
          inventoryNumber: form.inventory_number,
          categoryId: form.category_id,
          quantity: form.quantity,
          notes: form.notes || null,
        });
      }
      setDialogOpen(false);
      fetchData();
    } catch (err) {
      alert(err);
    }
  };

  const handleWriteOff = async (id: string) => {
    if (!confirm('Списать инструмент?')) return;
    try {
      await invoke('write_off_tool', { id });
      fetchData();
    } catch (err) {
      alert(err);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Инструмент</h1>
        <button onClick={openCreate} className="btn btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Добавить
        </button>
      </div>

      <div className="card p-4 mb-4 flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            className="input pl-10"
            placeholder="Поиск..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input w-40"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="all">Все</option>
          <option value="IN_STOCK">На складе</option>
          <option value="ISSUED">Выдан</option>
          <option value="WRITTEN_OFF">Списан</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left p-3">Название</th>
              <th className="text-left p-3">Инв. номер</th>
              <th className="text-left p-3">Категория</th>
              <th className="text-center p-3">Всего</th>
              <th className="text-center p-3">Выдано</th>
              <th className="text-center p-3">Доступно</th>
              <th className="text-right p-3">Действия</th>
            </tr>
          </thead>
          <tbody>
            {tools.map(tool => (
              <tr key={tool.id} className="border-t hover:bg-slate-50">
                <td className="p-3 font-medium">{tool.name}</td>
                <td className="p-3">{tool.inventory_number}</td>
                <td className="p-3">{tool.category?.name || '-'}</td>
                <td className="p-3 text-center">{tool.quantity}</td>
                <td className="p-3 text-center text-yellow-600 font-medium">{tool.issued_quantity}</td>
                <td className="p-3 text-center">
                  <span className={tool.available_quantity > 0 ? 'text-green-600 font-medium' : 'text-red-600'}>
                    {tool.available_quantity}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <button onClick={() => openEdit(tool)} className="p-2 hover:bg-slate-100 rounded">
                    <Edit className="w-4 h-4" />
                  </button>
                  {tool.status !== 'WRITTEN_OFF' && (
                    <button onClick={() => handleWriteOff(tool.id)} className="p-2 hover:bg-slate-100 rounded text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dialog */}
      {dialogOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              {editTool ? 'Редактировать' : 'Добавить инструмент'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Название *</label>
                <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Инвентарный номер *</label>
                <input className="input" value={form.inventory_number} onChange={e => setForm({ ...form, inventory_number: e.target.value })} required />
              </div>
              <div>
                <label className="label">Категория *</label>
                <select className="input" value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })}>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Количество</label>
                <input type="number" min="1" className="input" value={form.quantity} onChange={e => setForm({ ...form, quantity: parseInt(e.target.value) || 1 })} />
              </div>
              <div>
                <label className="label">Примечания</label>
                <input className="input" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setDialogOpen(false)} className="btn btn-secondary">Отмена</button>
                <button type="submit" className="btn btn-primary">Сохранить</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ================== Страница выдач ==================
function IssuancesPage() {
  const [issuances, setIssuances] = useState<IssuanceWithEmployee[]>([]);
  const [showActive, setShowActive] = useState(true);

  const fetchData = async () => {
    try {
      const data = await invoke<IssuanceWithEmployee[]>('get_issuances', { activeOnly: showActive });
      setIssuances(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchData();
  }, [showActive]);

  const handleReturn = async (id: string) => {
    if (!confirm('Принять возврат?')) return;
    try {
      await invoke('return_tool', { issuanceId: id, returnNotes: null });
      fetchData();
    } catch (err) {
      alert(err);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Выдачи</h1>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={showActive} onChange={e => setShowActive(e.target.checked)} />
          Только активные
        </label>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left p-3">Инструмент</th>
              <th className="text-left p-3">Сотрудник</th>
              <th className="text-center p-3">Кол-во</th>
              <th className="text-left p-3">Выдан</th>
              <th className="text-left p-3">Вернуть до</th>
              <th className="text-left p-3">Статус</th>
              <th className="text-right p-3">Действия</th>
            </tr>
          </thead>
          <tbody>
            {issuances.map(iss => (
              <tr key={iss.id} className="border-t hover:bg-slate-50">
                <td className="p-3">{iss.tool?.name || '-'}</td>
                <td className="p-3">{iss.employee ? `${iss.employee.last_name} ${iss.employee.first_name}` : '-'}</td>
                <td className="p-3 text-center">{iss.quantity}</td>
                <td className="p-3">{new Date(iss.issued_at).toLocaleDateString('ru-RU')}</td>
                <td className="p-3">{iss.expected_return_date ? new Date(iss.expected_return_date).toLocaleDateString('ru-RU') : '-'}</td>
                <td className="p-3">
                  {iss.returned_at ? (
                    <span className="px-2 py-1 rounded text-sm bg-green-100 text-green-700">Возвращён</span>
                  ) : iss.is_overdue ? (
                    <span className="px-2 py-1 rounded text-sm bg-red-100 text-red-700">Просрочен</span>
                  ) : (
                    <span className="px-2 py-1 rounded text-sm bg-yellow-100 text-yellow-700">Выдан</span>
                  )}
                </td>
                <td className="p-3 text-right">
                  {!iss.returned_at && (
                    <button onClick={() => handleReturn(iss.id)} className="btn btn-secondary text-sm">
                      <Check className="w-4 h-4 mr-1" /> Принять
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ================== Терминал выдачи ==================
function TerminalPage() {
  const [mode, setMode] = useState<'employee' | 'tool'>('employee');
  const [scanInput, setScanInput] = useState('');
  const [employee, setEmployee] = useState<EmployeeWithIssuances | null>(null);
  const [tool, setTool] = useState<ToolWithCategory | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleScan = async (code: string) => {
    if (!code.trim()) return;
    setMessage(null);

    try {
      if (mode === 'employee') {
        const data = await invoke<EmployeeWithIssuances>('get_employee', { id: code });
        setEmployee(data);
        setMode('tool');
      } else {
        const data = await invoke<ToolWithCategory>('get_tool', { id: code });
        setTool(data);
        setQuantity(1);
      }
    } catch (err) {
      setMessage({ type: 'error', text: String(err) });
    }
  };

  const handleIssue = async () => {
    if (!tool || !employee) return;
    try {
      await invoke('issue_tool', {
        toolId: tool.id,
        employeeId: employee.id,
        quantity: quantity,
        expectedReturnDate: null,
        notes: null,
      });
      setMessage({ type: 'success', text: `Выдано: ${tool.name} (${quantity} шт.)` });
      setTool(null);
      // Refresh employee data
      const data = await invoke<EmployeeWithIssuances>('get_employee', { id: employee.id });
      setEmployee(data);
    } catch (err) {
      setMessage({ type: 'error', text: String(err) });
    }
  };

  const handleReturn = async (issuanceId: string) => {
    try {
      await invoke('return_tool', { issuanceId, returnNotes: null });
      setMessage({ type: 'success', text: 'Инструмент принят' });
      setTool(null);
      const data = await invoke<EmployeeWithIssuances>('get_employee', { id: employee!.id });
      setEmployee(data);
    } catch (err) {
      setMessage({ type: 'error', text: String(err) });
    }
  };

  const reset = () => {
    setEmployee(null);
    setTool(null);
    setMode('employee');
    setMessage(null);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Терминал выдачи</h1>

      {/* Progress indicator */}
      <div className="flex items-center gap-2 mb-4">
        <span className={`px-3 py-1 rounded ${mode === 'employee' ? 'bg-blue-600 text-white' : 'bg-slate-200'}`}>
          1. Сотрудник
        </span>
        <ChevronRight className="w-4 h-4 text-slate-400" />
        <span className={`px-3 py-1 rounded ${mode === 'tool' ? 'bg-blue-600 text-white' : 'bg-slate-200'}`}>
          2. Инструмент
        </span>
      </div>

      {/* Scan input */}
      <div className="card p-4 mb-4">
        <input
          type="text"
          className="input text-lg"
          placeholder={mode === 'employee' ? 'Сканируйте QR-код сотрудника...' : 'Сканируйте QR-код инструмента...'}
          value={scanInput}
          onChange={e => setScanInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              handleScan(scanInput);
              setScanInput('');
            }
          }}
          autoFocus
        />
      </div>

      {/* Message */}
      {message && (
        <div className={`card p-4 mb-4 ${message.type === 'success' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
          {message.text}
        </div>
      )}

      {/* Employee info */}
      {employee && (
        <div className="card p-4 mb-4 bg-blue-50 border-blue-200">
          <div className="flex items-start gap-3">
            <Users className="w-8 h-8 text-blue-600" />
            <div className="flex-1">
              <h3 className="text-lg font-bold">{employee.last_name} {employee.first_name} {employee.middle_name || ''}</h3>
              <p className="text-sm text-slate-600">Таб. №: {employee.personnel_number}</p>

              {employee.issuances.length > 0 && (
                <div className="mt-2">
                  <p className="text-sm font-medium">На руках ({employee.issuances.length}):</p>
                  <ul className="text-sm">
                    {employee.issuances.map(iss => (
                      <li key={iss.id} className="flex items-center gap-2">
                        <Package className="w-4 h-4" />
                        {iss.tool?.name} ({iss.quantity} шт.)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <button onClick={reset} className="text-sm text-blue-600 hover:underline">Сменить</button>
          </div>
        </div>
      )}

      {/* Tool info */}
      {tool && (
        <div className={`card p-4 mb-4 ${tool.available_quantity > 0 ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'}`}>
          <div className="flex items-start gap-3">
            <Package className="w-8 h-8 text-green-600" />
            <div className="flex-1">
              <h3 className="text-lg font-bold">{tool.name}</h3>
              <p className="text-sm text-slate-600">Инв. №: {tool.inventory_number} • {tool.category?.name}</p>

              <div className="flex gap-4 mt-2 text-sm">
                <span>Всего: {tool.quantity}</span>
                <span>Выдано: {tool.issued_quantity}</span>
                <span className="font-medium">Доступно: {tool.available_quantity}</span>
              </div>

              {/* Issue or Return */}
              {tool.available_quantity > 0 ? (
                <div className="mt-4 space-y-2">
                  {tool.available_quantity > 1 && (
                    <div className="flex items-center gap-2">
                      <span>Количество:</span>
                      <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-8 h-8 border rounded">-</button>
                      <span className="w-8 text-center">{quantity}</span>
                      <button onClick={() => setQuantity(Math.min(tool.available_quantity, quantity + 1))} className="w-8 h-8 border rounded">+</button>
                    </div>
                  )}
                  <button onClick={handleIssue} className="btn btn-primary w-full">
                    <Check className="w-4 h-4 mr-2" /> Выдать {quantity > 1 ? `(${quantity} шт.)` : ''}
                  </button>
                </div>
              ) : tool.issuances[0]?.employee?.id === employee?.id ? (
                <button
                  onClick={() => handleReturn(tool.issuances[0].id)}
                  className="btn btn-secondary w-full mt-4"
                >
                  <ArrowRightLeft className="w-4 h-4 mr-2" /> Принять возврат
                </button>
              ) : (
                <p className="mt-4 text-red-600">Нет в наличии</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ================== Main App ==================
function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/*"
            element={
              <RequireAuth>
                <Layout>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/employees" element={<EmployeesPage />} />
                    <Route path="/tools" element={<ToolsPage />} />
                    <Route path="/issuances" element={<IssuancesPage />} />
                    <Route path="/terminal" element={<TerminalPage />} />
                  </Routes>
                </Layout>
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Загрузка...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" />;
  }

  return <>{children}</>;
}

export default App;
