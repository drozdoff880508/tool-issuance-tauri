use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::State;
use uuid::Uuid;
use chrono::{DateTime, Utc};
use bcrypt::{hash, verify, DEFAULT_COST};
use qrcode::QrCode;
use base64::{engine::general_purpose::STANDARD, Engine};

// ================== Модели данных ==================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Employee {
    pub id: String,
    pub last_name: String,
    pub first_name: String,
    pub middle_name: Option<String>,
    pub personnel_number: String,
    pub department: Option<String>,
    pub qr_code: String,
    pub is_active: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCategory {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tool {
    pub id: String,
    pub name: String,
    pub inventory_number: String,
    pub category_id: String,
    pub qr_code: String,
    pub status: String,
    pub quantity: i32,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolWithCategory {
    #[serde(flatten)]
    pub tool: Tool,
    pub category: Option<ToolCategory>,
    pub issued_quantity: i32,
    pub available_quantity: i32,
    pub issuances: Vec<IssuanceWithEmployee>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Issuance {
    pub id: String,
    pub tool_id: String,
    pub employee_id: String,
    pub quantity: i32,
    pub issued_at: String,
    pub issued_by: String,
    pub expected_return_date: Option<String>,
    pub returned_at: Option<String>,
    pub returned_by: Option<String>,
    pub notes: Option<String>,
    pub return_notes: Option<String>,
    pub is_overdue: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssuanceWithEmployee {
    #[serde(flatten)]
    pub issuance: Issuance,
    pub employee: Option<Employee>,
    pub tool: Option<ToolWithCategory>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmployeeWithIssuances {
    #[serde(flatten)]
    pub employee: Employee,
    pub issuances: Vec<IssuanceWithTool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssuanceWithTool {
    #[serde(flatten)]
    pub issuance: Issuance,
    pub tool: Option<ToolWithCategory>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password: String,
    pub role: String,
    pub name: String,
    pub is_active: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Session {
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Database {
    pub employees: Vec<Employee>,
    pub categories: Vec<ToolCategory>,
    pub tools: Vec<Tool>,
    pub issuances: Vec<Issuance>,
    pub users: Vec<User>,
}

// ================== Состояние приложения ==================

pub struct AppState {
    pub db: Mutex<Database>,
    pub session: Mutex<Option<Session>>,
    pub data_path: PathBuf,
}

impl AppState {
    pub fn new(app_handle: &tauri::AppHandle) -> Self {
        let data_dir = app_handle.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("./data"));
        fs::create_dir_all(&data_dir).ok();
        let data_path = data_dir.join("data.json");
        
        let db = if data_path.exists() {
            let content = fs::read_to_string(&data_path).unwrap_or_default();
            serde_json::from_str(&content).unwrap_or_else(|_| Self::init_db())
        } else {
            Self::init_db()
        };
        
        Self {
            db: Mutex::new(db),
            session: Mutex::new(None),
            data_path,
        }
    }
    
    fn init_db() -> Database {
        Database {
            employees: vec![],
            categories: vec![
                ToolCategory { id: "cat1".to_string(), name: "Обычный".to_string(), description: Some("Обычный инструмент".to_string()) },
                ToolCategory { id: "cat2".to_string(), name: "Особо ценный".to_string(), description: Some("Особо ценный инструмент".to_string()) },
            ],
            tools: vec![],
            issuances: vec![],
            users: vec![
                User {
                    id: Uuid::new_v4().to_string(),
                    username: "admin".to_string(),
                    password: hash("admin123", DEFAULT_COST).unwrap(),
                    role: "ADMIN".to_string(),
                    name: "Администратор".to_string(),
                    is_active: true,
                    created_at: Utc::now().to_rfc3339(),
                },
                User {
                    id: Uuid::new_v4().to_string(),
                    username: "storekeeper".to_string(),
                    password: hash("store123", DEFAULT_COST).unwrap(),
                    role: "STOREKEEPER".to_string(),
                    name: "Кладовщик".to_string(),
                    is_active: true,
                    created_at: Utc::now().to_rfc3339(),
                },
            ],
        }
    }
    
    pub fn save(&self) {
        if let Ok(db) = self.db.lock() {
            if let Ok(json) = serde_json::to_string_pretty(&*db) {
                fs::write(&self.data_path, json).ok();
            }
        }
    }
}

// ================== Вспомогательные функции ==================

fn generate_qr_code() -> String {
    format!("QR-{}", Uuid::new_v4())
}

fn get_issued_quantity(tool_id: &str, issuances: &[Issuance]) -> i32 {
    issuances
        .iter()
        .filter(|i| i.tool_id == tool_id && i.returned_at.is_none())
        .map(|i| i.quantity)
        .sum()
}

// ================== Tauri Commands ==================

// Аутентификация
#[tauri::command]
fn login(state: State<AppState>, username: String, password: String) -> Result<Session, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let user = db.users
        .iter()
        .find(|u| u.username == username && u.is_active)
        .ok_or("Пользователь не найден")?;
    
    let valid = verify(&password, &user.password).map_err(|e| e.to_string())?;
    if !valid {
        return Err("Неверный пароль".to_string());
    }
    
    let session = Session {
        user_id: user.id.clone(),
        username: user.username.clone(),
        role: user.role.clone(),
        name: user.name.clone(),
    };
    
    drop(db);
    let mut sess = state.session.lock().map_err(|e| e.to_string())?;
    *sess = Some(session.clone());
    
    Ok(session)
}

#[tauri::command]
fn logout(state: State<AppState>) -> Result<(), String> {
    let mut sess = state.session.lock().map_err(|e| e.to_string())?;
    *sess = None;
    Ok(())
}

#[tauri::command]
fn get_session(state: State<AppState>) -> Result<Option<Session>, String> {
    let sess = state.session.lock().map_err(|e| e.to_string())?;
    Ok(sess.clone())
}

// Сотрудники
#[tauri::command]
fn get_employees(state: State<AppState>) -> Result<Vec<Employee>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    Ok(db.employees.clone())
}

#[tauri::command]
fn get_employee(state: State<AppState>, id: String) -> Result<EmployeeWithIssuances, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let employee = db.employees
        .iter()
        .find(|e| e.id == id || e.qr_code == id || e.personnel_number == id)
        .ok_or("Сотрудник не найден")?
        .clone();
    
    let issuances: Vec<IssuanceWithTool> = db.issuances
        .iter()
        .filter(|i| i.employee_id == employee.id && i.returned_at.is_none())
        .map(|iss| {
            let tool = db.tools.iter().find(|t| t.id == iss.tool_id);
            let category = tool.and_then(|t| db.categories.iter().find(|c| c.id == t.category_id).cloned());
            
            let issued_qty = tool.map(|t| get_issued_quantity(&t.id, &db.issuances)).unwrap_or(0);
            
            IssuanceWithTool {
                issuance: iss.clone(),
                tool: tool.map(|t| ToolWithCategory {
                    tool: t.clone(),
                    category,
                    issued_quantity: issued_qty,
                    available_quantity: t.quantity - issued_qty,
                    issuances: vec![],
                }),
            }
        })
        .collect();
    
    Ok(EmployeeWithIssuances {
        employee,
        issuances,
    })
}

#[tauri::command]
fn create_employee(
    state: State<AppState>,
    last_name: String,
    first_name: String,
    middle_name: Option<String>,
    personnel_number: String,
    department: Option<String>,
) -> Result<Employee, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    if db.employees.iter().any(|e| e.personnel_number == personnel_number) {
        return Err("Сотрудник с таким табельным номером уже существует".to_string());
    }
    
    let employee = Employee {
        id: Uuid::new_v4().to_string(),
        last_name,
        first_name,
        middle_name,
        personnel_number,
        department,
        qr_code: generate_qr_code(),
        is_active: true,
        created_at: Utc::now().to_rfc3339(),
    };
    
    db.employees.push(employee.clone());
    drop(db);
    state.save();
    
    Ok(employee)
}

#[tauri::command]
fn update_employee(
    state: State<AppState>,
    id: String,
    last_name: String,
    first_name: String,
    middle_name: Option<String>,
    personnel_number: String,
    department: Option<String>,
    is_active: bool,
) -> Result<Employee, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    let employee = db.employees
        .iter_mut()
        .find(|e| e.id == id)
        .ok_or("Сотрудник не найден")?;
    
    employee.last_name = last_name;
    employee.first_name = first_name;
    employee.middle_name = middle_name;
    employee.personnel_number = personnel_number;
    employee.department = department;
    employee.is_active = is_active;
    
    let result = employee.clone();
    drop(db);
    state.save();
    
    Ok(result)
}

#[tauri::command]
fn delete_employee(state: State<AppState>, id: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    db.employees.retain(|e| e.id != id);
    drop(db);
    state.save();
    
    Ok(())
}

// Категории
#[tauri::command]
fn get_categories(state: State<AppState>) -> Result<Vec<ToolCategory>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    Ok(db.categories.clone())
}

#[tauri::command]
fn create_category(state: State<AppState>, name: String, description: Option<String>) -> Result<ToolCategory, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    let category = ToolCategory {
        id: Uuid::new_v4().to_string(),
        name,
        description,
    };
    
    db.categories.push(category.clone());
    drop(db);
    state.save();
    
    Ok(category)
}

// Инструменты
#[tauri::command]
fn get_tools(state: State<AppState>, search: Option<String>, status: Option<String>) -> Result<Vec<ToolWithCategory>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let mut result: Vec<ToolWithCategory> = db.tools
        .iter()
        .filter(|t| {
            if let Some(s) = &status {
                if s != "all" && t.status != *s {
                    return false;
                }
            }
            if let Some(s) = &search {
                let s_lower = s.to_lowercase();
                if !t.name.to_lowercase().contains(&s_lower) && 
                   !t.inventory_number.to_lowercase().contains(&s_lower) {
                    return false;
                }
            }
            true
        })
        .map(|t| {
            let category = db.categories.iter().find(|c| c.id == t.category_id).cloned();
            let issued_quantity = get_issued_quantity(&t.id, &db.issuances);
            let issuances: Vec<IssuanceWithEmployee> = db.issuances
                .iter()
                .filter(|i| i.tool_id == t.id && i.returned_at.is_none())
                .map(|iss| {
                    let employee = db.employees.iter().find(|e| e.id == iss.employee_id).cloned();
                    IssuanceWithEmployee {
                        issuance: iss.clone(),
                        employee,
                        tool: None,
                    }
                })
                .collect();
            
            ToolWithCategory {
                tool: t.clone(),
                category,
                issued_quantity,
                available_quantity: t.quantity - issued_quantity,
                issuances,
            }
        })
        .collect();
    
    result.sort_by(|a, b| a.tool.name.cmp(&b.tool.name));
    Ok(result)
}

#[tauri::command]
fn get_tool(state: State<AppState>, id: String) -> Result<ToolWithCategory, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let tool = db.tools
        .iter()
        .find(|t| t.id == id || t.qr_code == id || t.inventory_number == id)
        .ok_or("Инструмент не найден")?;
    
    let category = db.categories.iter().find(|c| c.id == tool.category_id).cloned();
    let issued_quantity = get_issued_quantity(&tool.id, &db.issuances);
    let issuances: Vec<IssuanceWithEmployee> = db.issuances
        .iter()
        .filter(|i| i.tool_id == tool.id && i.returned_at.is_none())
        .map(|iss| {
            let employee = db.employees.iter().find(|e| e.id == iss.employee_id).cloned();
            IssuanceWithEmployee {
                issuance: iss.clone(),
                employee,
                tool: None,
            }
        })
        .collect();
    
    Ok(ToolWithCategory {
        tool: tool.clone(),
        category,
        issued_quantity,
        available_quantity: tool.quantity - issued_quantity,
        issuances,
    })
}

#[tauri::command]
fn create_tool(
    state: State<AppState>,
    name: String,
    inventory_number: String,
    category_id: String,
    quantity: i32,
    notes: Option<String>,
) -> Result<Tool, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    if db.tools.iter().any(|t| t.inventory_number == inventory_number) {
        return Err("Инструмент с таким инвентарным номером уже существует".to_string());
    }
    
    let tool = Tool {
        id: Uuid::new_v4().to_string(),
        name,
        inventory_number,
        category_id,
        qr_code: generate_qr_code(),
        status: "IN_STOCK".to_string(),
        quantity: quantity.max(1),
        notes,
        created_at: Utc::now().to_rfc3339(),
    };
    
    db.tools.push(tool.clone());
    drop(db);
    state.save();
    
    Ok(tool)
}

#[tauri::command]
fn update_tool(
    state: State<AppState>,
    id: String,
    name: String,
    inventory_number: String,
    category_id: String,
    quantity: i32,
    notes: Option<String>,
) -> Result<Tool, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    if db.tools.iter().any(|t| t.inventory_number == inventory_number && t.id != id) {
        return Err("Инструмент с таким инвентарным номером уже существует".to_string());
    }
    
    let tool = db.tools
        .iter_mut()
        .find(|t| t.id == id)
        .ok_or("Инструмент не найден")?;
    
    tool.name = name;
    tool.inventory_number = inventory_number;
    tool.category_id = category_id;
    tool.quantity = quantity.max(1);
    tool.notes = notes;
    
    let result = tool.clone();
    drop(db);
    state.save();
    
    Ok(result)
}

#[tauri::command]
fn write_off_tool(state: State<AppState>, id: String) -> Result<Tool, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    
    let active_issuance = db.issuances.iter().any(|i| i.tool_id == id && i.returned_at.is_none());
    if active_issuance {
        return Err("Нельзя списать выданный инструмент".to_string());
    }
    
    let tool = db.tools
        .iter_mut()
        .find(|t| t.id == id)
        .ok_or("Инструмент не найден")?;
    
    tool.status = "WRITTEN_OFF".to_string();
    
    let result = tool.clone();
    drop(db);
    state.save();
    
    Ok(result)
}

// Выдачи
#[tauri::command]
fn get_issuances(
    state: State<AppState>,
    active_only: Option<bool>,
    employee_id: Option<String>,
    tool_id: Option<String>,
) -> Result<Vec<IssuanceWithEmployee>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let mut result: Vec<IssuanceWithEmployee> = db.issuances
        .iter()
        .filter(|i| {
            if active_only.unwrap_or(false) && i.returned_at.is_some() {
                return false;
            }
            if let Some(eid) = &employee_id {
                if i.employee_id != *eid {
                    return false;
                }
            }
            if let Some(tid) = &tool_id {
                if i.tool_id != *tid {
                    return false;
                }
            }
            true
        })
        .map(|iss| {
            let employee = db.employees.iter().find(|e| e.id == iss.employee_id).cloned();
            let tool = db.tools.iter().find(|t| t.id == iss.tool_id);
            let category = tool.and_then(|t| db.categories.iter().find(|c| c.id == t.category_id).cloned());
            
            let issued_qty = tool.map(|t| get_issued_quantity(&t.id, &db.issuances)).unwrap_or(0);
            
            IssuanceWithEmployee {
                issuance: iss.clone(),
                employee,
                tool: tool.map(|t| ToolWithCategory {
                    tool: t.clone(),
                    category,
                    issued_quantity: issued_qty,
                    available_quantity: t.quantity - issued_qty,
                    issuances: vec![],
                }),
            }
        })
        .collect();
    
    result.sort_by(|a, b| b.issuance.issued_at.cmp(&a.issuance.issued_at));
    Ok(result)
}

#[tauri::command]
fn issue_tool(
    state: State<AppState>,
    tool_id: String,
    employee_id: String,
    quantity: i32,
    expected_return_date: Option<String>,
    notes: Option<String>,
) -> Result<IssuanceWithEmployee, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    let session = state.session.lock().map_err(|e| e.to_string())?;
    let issued_by = session.as_ref().map(|s| s.user_id.clone()).unwrap_or_default();
    
    // Проверяем сотрудника
    let employee = db.employees
        .iter()
        .find(|e| e.id == employee_id && e.is_active)
        .ok_or("Сотрудник не найден или неактивен")?;
    
    // Проверяем инструмент
    let tool = db.tools
        .iter()
        .find(|t| t.id == tool_id)
        .ok_or("Инструмент не найден")?;
    
    if tool.status == "WRITTEN_OFF" {
        return Err("Инструмент списан".to_string());
    }
    
    // Проверяем доступное количество
    let issued_qty = get_issued_quantity(&tool_id, &db.issuances);
    let available = tool.quantity - issued_qty;
    
    if available < quantity {
        return Err(format!("Недостаточно инструмента. Доступно: {}", available));
    }
    
    let issuance = Issuance {
        id: Uuid::new_v4().to_string(),
        tool_id: tool_id.clone(),
        employee_id: employee_id.clone(),
        quantity: quantity.max(1),
        issued_at: Utc::now().to_rfc3339(),
        issued_by,
        expected_return_date,
        returned_at: None,
        returned_by: None,
        notes,
        return_notes: None,
        is_overdue: false,
    };
    
    db.issuances.push(issuance.clone());
    
    let result = IssuanceWithEmployee {
        issuance: issuance,
        employee: Some(employee.clone()),
        tool: None,
    };
    
    drop(db);
    state.save();
    
    Ok(result)
}

#[tauri::command]
fn return_tool(
    state: State<AppState>,
    issuance_id: String,
    return_notes: Option<String>,
) -> Result<IssuanceWithEmployee, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    let session = state.session.lock().map_err(|e| e.to_string())?;
    let returned_by = session.as_ref().map(|s| s.user_id.clone()).unwrap_or_default();
    
    let issuance = db.issuances
        .iter_mut()
        .find(|i| i.id == issuance_id)
        .ok_or("Выдача не найдена")?;
    
    if issuance.returned_at.is_some() {
        return Err("Инструмент уже возвращён".to_string());
    }
    
    let employee = db.employees.iter().find(|e| e.id == issuance.employee_id).cloned();
    
    issuance.returned_at = Some(Utc::now().to_rfc3339());
    issuance.returned_by = Some(returned_by);
    issuance.return_notes = return_notes;
    
    let result = IssuanceWithEmployee {
        issuance: issuance.clone(),
        employee,
        tool: None,
    };
    
    drop(db);
    state.save();
    
    Ok(result)
}

// Статистика
#[tauri::command]
fn get_stats(state: State<AppState>) -> Result<serde_json::Value, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    
    let total_tools: i32 = db.tools.iter().map(|t| t.quantity).sum();
    let total_issued: i32 = db.issuances
        .iter()
        .filter(|i| i.returned_at.is_none())
        .map(|i| i.quantity)
        .sum();
    let active_issuances = db.issuances.iter().filter(|i| i.returned_at.is_none()).count();
    let overdue_issuances = db.issuances.iter().filter(|i| i.returned_at.is_none() && i.is_overdue).count();
    
    Ok(serde_json::json!({
        "total_employees": db.employees.len(),
        "active_employees": db.employees.iter().filter(|e| e.is_active).count(),
        "total_tools": total_tools,
        "available_tools": total_tools - total_issued,
        "issued_tools": total_issued,
        "written_off_tools": db.tools.iter().filter(|t| t.status == "WRITTEN_OFF").count(),
        "active_issuances": active_issuances,
        "overdue_issuances": overdue_issuances,
    }))
}

// QR код
#[tauri::command]
fn generate_qr_image(data: String) -> Result<String, String> {
    let code = QrCode::new(data).map_err(|e| e.to_string())?;
    let image = code.render::<image::Luma<u8>>().build();
    
    let mut buffer = Vec::new();
    image.write_to(&mut std::io::Cursor::new(&mut buffer), image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    
    Ok(STANDARD.encode(&buffer))
}

// Экспорт
#[tauri::command]
fn export_data(state: State<AppState>) -> Result<String, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    serde_json::to_string_pretty(&*db).map_err(|e| e.to_string())
}

#[tauri::command]
fn import_data(state: State<AppState>, data: String) -> Result<(), String> {
    let new_db: Database = serde_json::from_str(&data).map_err(|e| e.to_string())?;
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    *db = new_db;
    drop(db);
    state.save();
    Ok(())
}

// ================== Tauri Setup ==================

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let state = AppState::new(app.handle());
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Auth
            login,
            logout,
            get_session,
            // Employees
            get_employees,
            get_employee,
            create_employee,
            update_employee,
            delete_employee,
            // Categories
            get_categories,
            create_category,
            // Tools
            get_tools,
            get_tool,
            create_tool,
            update_tool,
            write_off_tool,
            // Issuances
            get_issuances,
            issue_tool,
            return_tool,
            // Stats
            get_stats,
            // QR
            generate_qr_image,
            // Export/Import
            export_data,
            import_data,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
