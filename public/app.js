// ============================================
// PATRÓN OBSERVER - Implementación completa
// ============================================

/**
 * Clase Observer base para actualizar la UI cuando ocurren eventos
 */
class AttendanceObserver {
  constructor() {
    this.update = this.update.bind(this);
  }

  update(eventType, payload) {
    // Método que será sobrescrito por los observadores concretos
    throw new Error('El método update debe ser implementado');
  }
}

/**
 * Observer para actualizar la tabla de registros
 */
class TableObserver extends AttendanceObserver {
  constructor(tableBody, recordsCount) {
    super();
    this.tableBody = tableBody;
    this.recordsCount = recordsCount;
  }

  update(eventType, payload) {
    if (eventType === 'attendance:created' || eventType === 'attendance:updated') {
      this.loadAll();
    }
  }

  async loadAll() {
    try {
      const res = await fetch('/attendances');
      const data = await res.json();
      this.renderTable(data);
    } catch (err) {
      console.error('Error al cargar registros:', err);
      this.showError('Error al cargar los registros');
    }
  }

  renderTable(records) {
    this.tableBody.innerHTML = '';
    
    if (!records || records.length === 0) {
      const row = document.createElement('tr');
      row.className = 'empty-row';
      row.innerHTML = '<td colspan="7">No hay registros disponibles</td>';
      this.tableBody.appendChild(row);
      this.recordsCount.textContent = '0 registros';
      return;
    }

    records.forEach(r => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${r.id}</td>
        <td><strong>${r.employeeId}</strong></td>
        <td>${r.name || '--'}</td>
        <td>${this.formatDate(r.date)}</td>
        <td>${r.checkin || '<span style="color: #999;">--:--</span>'}</td>
        <td>${r.checkout || '<span style="color: #999;">--:--</span>'}</td>
        <td>${this.renderStatus(r.status)}</td>
      `;
      this.tableBody.appendChild(row);
    });

    this.recordsCount.textContent = `${records.length} ${records.length === 1 ? 'registro' : 'registros'}`;
  }

  formatDate(dateString) {
    if (!dateString) return '--';
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString('es-ES', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  }

  renderStatus(status) {
    const statusMap = {
      'present': { text: 'Presente', class: 'present' },
      'late': { text: 'Retraso', class: 'late' },
      'absent': { text: 'Ausente', class: 'absent' },
      'unknown': { text: 'Desconocido', class: 'unknown' }
    };
    
    const statusInfo = statusMap[status] || statusMap['unknown'];
    return `<span class="status-badge ${statusInfo.class}">${statusInfo.text}</span>`;
  }

  showError(message) {
    const msgDiv = document.getElementById('msg');
    msgDiv.className = 'message error';
    msgDiv.textContent = message;
    setTimeout(() => {
      msgDiv.className = 'message';
      msgDiv.textContent = '';
    }, 5000);
  }
}

/**
 * Observer para mostrar mensajes de notificación
 */
class MessageObserver extends AttendanceObserver {
  constructor(messageDiv) {
    super();
    this.messageDiv = messageDiv;
  }

  update(eventType, payload) {
    if (eventType === 'attendance:created') {
      this.showSuccess(`✅ Check-in registrado para ${payload.name || payload.employeeId} a las ${payload.time}`);
    } else if (eventType === 'attendance:updated') {
      this.showSuccess(`🚪 Check-out registrado para ${payload.employeeId} a las ${payload.time}`);
    }
  }

  showSuccess(message) {
    this.messageDiv.className = 'message success';
    this.messageDiv.textContent = message;
    setTimeout(() => {
      this.messageDiv.className = 'message';
      this.messageDiv.textContent = '';
    }, 5000);
  }

  showError(message) {
    this.messageDiv.className = 'message error';
    this.messageDiv.textContent = message;
    setTimeout(() => {
      this.messageDiv.className = 'message';
      this.messageDiv.textContent = '';
    }, 5000);
  }

  showInfo(message) {
    this.messageDiv.className = 'message info';
    this.messageDiv.textContent = message;
    setTimeout(() => {
      this.messageDiv.className = 'message';
      this.messageDiv.textContent = '';
    }, 3000);
  }
}

/**
 * Observer para alertas de retrasos
 */
class AlertObserver extends AttendanceObserver {
  constructor(alertsContainer) {
    super();
    this.alertsContainer = alertsContainer;
  }

  update(eventType, payload) {
    if (eventType === 'attendance:late') {
      this.showLateAlert(payload);
    }
  }

  showLateAlert(payload) {
    const alert = document.createElement('div');
    alert.className = 'alert warning';
    alert.innerHTML = `
      <div class="alert-icon">⚠️</div>
      <div class="alert-content">
        <div class="alert-title">Retraso Detectado</div>
        <div class="alert-message">
          Empleado <strong>${payload.employeeId}</strong> llegó tarde 
          <strong>${payload.minutesLate} minutos</strong> después de la hora programada (${payload.scheduledStart})
        </div>
      </div>
      <button class="alert-close" onclick="this.parentElement.remove()">×</button>
    `;
    
    this.alertsContainer.appendChild(alert);
    
    // Auto-remover después de 10 segundos
    setTimeout(() => {
      if (alert.parentNode) {
        alert.style.animation = 'slideIn 0.3s ease-out reverse';
        setTimeout(() => alert.remove(), 300);
      }
    }, 10000);
  }
}

/**
 * Gestor de Observers (Subject) - Patrón Observer
 */
class AttendanceSubject {
  constructor() {
    this.observers = [];
  }

  subscribe(observer) {
    this.observers.push(observer);
  }

  unsubscribe(observer) {
    this.observers = this.observers.filter(obs => obs !== observer);
  }

  notify(eventType, payload) {
    this.observers.forEach(observer => {
      try {
        observer.update(eventType, payload);
      } catch (error) {
        console.error('Error en observer:', error);
      }
    });
  }
}

// ============================================
// INICIALIZACIÓN Y CONFIGURACIÓN
// ============================================

// Referencias DOM
const tableBody = document.getElementById('attendanceTableBody');
const msgDiv = document.getElementById('msg');
const alertsContainer = document.getElementById('alertsContainer');
const connectionStatus = document.getElementById('connectionStatus');
const statusText = document.getElementById('statusText');

// Inicializar Socket.IO
const socket = io();

// Crear Subject (gestor de observers)
const attendanceSubject = new AttendanceSubject();

// Crear Observers
const tableObserver = new TableObserver(tableBody, document.getElementById('recordsCount'));
const messageObserver = new MessageObserver(msgDiv);
const alertObserver = new AlertObserver(alertsContainer);

// Suscribir observers al subject
attendanceSubject.subscribe(tableObserver);
attendanceSubject.subscribe(messageObserver);
attendanceSubject.subscribe(alertObserver);

// ============================================
// MANEJO DE EVENTOS DE SOCKET.IO (Observer Pattern)
// ============================================

socket.on('connect', () => {
  console.log('✅ Conectado al servidor');
  connectionStatus.classList.add('connected');
  statusText.textContent = 'Conectado';
  messageObserver.showInfo('🟢 Conectado al servidor en tiempo real');
});

socket.on('disconnect', () => {
  console.log('❌ Desconectado del servidor');
  connectionStatus.classList.remove('connected');
  statusText.textContent = 'Desconectado';
  messageObserver.showError('🔴 Desconectado del servidor');
});

socket.on('connection', (data) => {
  console.log('Mensaje del servidor:', data.message);
});

// Escuchar eventos de asistencia y notificar a los observers
socket.on('attendance:created', (payload) => {
  console.log('Evento recibido: attendance:created', payload);
  attendanceSubject.notify('attendance:created', payload);
});

socket.on('attendance:updated', (payload) => {
  console.log('Evento recibido: attendance:updated', payload);
  attendanceSubject.notify('attendance:updated', payload);
});

socket.on('attendance:late', (payload) => {
  console.log('Evento recibido: attendance:late', payload);
  attendanceSubject.notify('attendance:late', payload);
});

// ============================================
// FUNCIONES DE REGISTRO
// ============================================

// Establecer fecha y hora actuales por defecto
function setDefaultDateTime() {
  const dateInput = document.getElementById('date');
  const timeInput = document.getElementById('time');
  
  if (!dateInput.value) {
    const today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;
  }
  
  if (!timeInput.value) {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    timeInput.value = `${hours}:${minutes}`;
  }
}

// Registrar Check-in
document.getElementById('checkinBtn').addEventListener('click', async () => {
  setDefaultDateTime();
  
  const employeeId = document.getElementById('employeeId').value.trim();
  const name = document.getElementById('name').value.trim();
  const time = document.getElementById('time').value;
  const date = document.getElementById('date').value;

  if (!employeeId || !name || !time || !date) {
    messageObserver.showError('⚠️ Completa todos los campos requeridos');
    return;
  }

  const btn = document.getElementById('checkinBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Registrando...';

  try {
    const res = await fetch('/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId, name, date, time })
    });

    const data = await res.json();

    if (res.ok) {
      // Limpiar formulario
      document.getElementById('employeeId').value = '';
      document.getElementById('name').value = '';
      // Los eventos de Socket.IO notificarán automáticamente a los observers
    } else {
      messageObserver.showError(data.error || 'Error al registrar check-in');
    }
  } catch (err) {
    console.error('Error:', err);
    messageObserver.showError('Error de conexión al registrar check-in');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '✅ Registrar Entrada';
  }
});

// Registrar Check-out
document.getElementById('checkoutBtn').addEventListener('click', async () => {
  setDefaultDateTime();
  
  const employeeId = document.getElementById('employeeId').value.trim();
  const time = document.getElementById('time').value;
  const date = document.getElementById('date').value;

  if (!employeeId || !time || !date) {
    messageObserver.showError('⚠️ Completa ID Empleado, Fecha y Hora');
    return;
  }

  const btn = document.getElementById('checkoutBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Registrando...';

  try {
    const res = await fetch('/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId, date, time })
    });

    const data = await res.json();

    if (res.ok) {
      // Limpiar formulario
      document.getElementById('employeeId').value = '';
      document.getElementById('name').value = '';
      // Los eventos de Socket.IO notificarán automáticamente a los observers
    } else {
      messageObserver.showError(data.error || 'Error al registrar check-out');
    }
  } catch (err) {
    console.error('Error:', err);
    messageObserver.showError('Error de conexión al registrar check-out');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🚪 Registrar Salida';
  }
});

// ============================================
// FUNCIONES DE CONSULTA
// ============================================

// Consultar por rango de fechas
document.getElementById('loadBtn').addEventListener('click', async () => {
  const startDate = document.getElementById('startDate').value;
  const endDate = document.getElementById('endDate').value;

  if (!startDate || !endDate) {
    messageObserver.showError('⚠️ Selecciona ambas fechas');
    return;
  }

  if (startDate > endDate) {
    messageObserver.showError('⚠️ La fecha de inicio debe ser anterior a la fecha final');
    return;
  }

  const btn = document.getElementById('loadBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Buscando...';

  try {
    const res = await fetch(`/attendances?startDate=${startDate}&endDate=${endDate}`);
    const data = await res.json();
    tableObserver.renderTable(data);
    messageObserver.showInfo(`📊 Se encontraron ${data.length} registros`);
  } catch (err) {
    console.error('Error:', err);
    messageObserver.showError('Error al cargar los registros');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🔍 Buscar';
  }
});

// Cargar todos los registros
document.getElementById('loadAllBtn').addEventListener('click', async () => {
  const btn = document.getElementById('loadAllBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Cargando...';

  try {
    await tableObserver.loadAll();
    messageObserver.showInfo('📋 Todos los registros cargados');
  } catch (err) {
    messageObserver.showError('Error al cargar los registros');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📋 Ver Todos';
  }
});

// ============================================
// INICIALIZACIÓN AL CARGAR LA PÁGINA
// ============================================

// Cargar registros al iniciar
document.addEventListener('DOMContentLoaded', () => {
  setDefaultDateTime();
  tableObserver.loadAll();
});

// Prevenir envío del formulario
document.getElementById('attendanceForm').addEventListener('submit', (e) => {
  e.preventDefault();
});
