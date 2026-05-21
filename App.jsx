import React, { useState, useRef, useEffect } from 'react';
import { Send, CreditCard, Wallet, Menu, ChevronLeft, ChevronRight, MessageSquare, List, Users, CheckCircle, Plus } from 'lucide-react';

const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

const getMonthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const formatMonthDisplay = (date) => {
  const m = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return m.charAt(0).toUpperCase() + m.slice(1);
};

// localStorage helpers
const loadFromStorage = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch { return fallback; }
};

const saveToStorage = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value));
};

export default function App() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState('chat');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const monthKey = getMonthKey(currentDate);

  // Persistent State (saved in localStorage)
  const [monthlyData, setMonthlyData] = useState(() => loadFromStorage('fluxo_monthly', {}));
  const [debts, setDebts] = useState(() => loadFromStorage('fluxo_debts', []));
  const creditLimit = 1800;

  // Local UI State
  const [inputValue, setInputValue] = useState('');
  const [newDebtName, setNewDebtName] = useState('');
  const [newDebtValue, setNewDebtValue] = useState('');
  const [editingTxId, setEditingTxId] = useState(null);
  const [editDesc, setEditDesc] = useState('');

  const messagesEndRef = useRef(null);

  // Auto-save to localStorage whenever data changes
  useEffect(() => { saveToStorage('fluxo_monthly', monthlyData); }, [monthlyData]);
  useEffect(() => { saveToStorage('fluxo_debts', debts); }, [debts]);

  // Initialize month data if it doesn't exist
  useEffect(() => {
    if (!monthlyData[monthKey]) {
      setMonthlyData(prev => ({
        ...prev,
        [monthKey]: {
          debitBalance: 0,
          creditSpent: 0,
          investmentsRescued: 0,
          pendingTransaction: null,
          transactions: [],
          messages: [{
            id: Date.now(),
            text: `Bem-vindo a ${formatMonthDisplay(currentDate)}!\n\nSou seu Assistente do Fluxo.\n\n👉 Diga seu saldo: "recebi 1300".\n👉 Lance gastos: "Uber 30 d"\n👉 Parcelei algo? "Tênis 300 em 3x c"`,
            sender: 'bot',
            time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
          }]
        }
      }));
    }
  }, [monthKey, currentDate]);

  const data = monthlyData[monthKey] || { debitBalance: 0, creditSpent: 0, investmentsRescued: 0, messages: [], transactions: [], pendingTransaction: null };

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [data.messages, activeTab]);

  // --- Core Logic (all local, no API) ---

  const addBotMessage = (text) => {
    const newMessage = { id: Date.now(), text, sender: 'bot', time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) };
    setMonthlyData(prev => {
      const currentMonthData = prev[monthKey];
      return { ...prev, [monthKey]: { ...currentMonthData, messages: [...currentMonthData.messages, newMessage] } };
    });
  };

  const addUserMessage = (text) => {
    const newMessage = { id: Date.now(), text, sender: 'user', time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) };
    setMonthlyData(prev => {
      const currentMonthData = prev[monthKey];
      return { ...prev, [monthKey]: { ...currentMonthData, messages: [...currentMonthData.messages, newMessage] } };
    });
  };

  const processInstallments = (totalAmount, installments, desc, account) => {
    const installmentValue = totalAmount / installments;
    
    setMonthlyData(prev => {
      const newData = { ...prev };
      let tempDate = new Date(currentDate);
      
      for (let i = 0; i < installments; i++) {
        const mKey = getMonthKey(tempDate);
        
        if (!newData[mKey]) {
          newData[mKey] = { debitBalance: 0, creditSpent: 0, investmentsRescued: 0, pendingTransaction: null, transactions: [], messages: [] };
        }
        
        const monthData = { ...newData[mKey] };
        const parcelDesc = installments > 1 ? `${desc} (${i + 1}/${installments})` : desc;
        
        const newTx = {
          id: Date.now() + i,
          type: account,
          amount: installmentValue,
          desc: parcelDesc,
          time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
          date: tempDate.toLocaleDateString('pt-BR')
        };
        
        monthData.transactions = [newTx, ...monthData.transactions];
        if (account === 'credito') monthData.creditSpent += installmentValue;
        if (account === 'debito') monthData.debitBalance -= installmentValue;
        
        newData[mKey] = monthData;
        tempDate = new Date(tempDate.getFullYear(), tempDate.getMonth() + 1, 1);
      }
      return newData;
    });

    if (installments > 1) {
      addBotMessage(`✅ ${formatCurrency(totalAmount)} parcelado em ${installments}x de ${formatCurrency(installmentValue)} no ${account === 'credito' ? 'Crédito' : 'Débito'}.`);
    } else {
      addBotMessage(`✅ ${formatCurrency(totalAmount)} adicionado ao ${account === 'credito' ? 'Crédito' : 'Débito'}.`);
    }
  };

  const handleSend = () => {
    if (!inputValue.trim()) return;
    const userText = inputValue.trim();
    addUserMessage(userText);
    setInputValue('');

    const lowerText = userText.toLowerCase();

    if (data.pendingTransaction) {
      if (data.pendingTransaction.confirmLimit) {
        if (lowerText === 'sim' || lowerText === 's') {
          processInstallments(data.pendingTransaction.amount, data.pendingTransaction.installments, data.pendingTransaction.desc, data.pendingTransaction.account);
          setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: null } }));
        } else if (lowerText === 'nao' || lowerText === 'não' || lowerText === 'n') {
          setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: null } }));
          addBotMessage(`❌ Gasto cancelado.`);
        } else {
          addBotMessage(`Por favor, responda com Sim ou Não.`);
        }
        return;
      }
      
      const isCredito = /credito|crédito|\bc\b$/i.test(lowerText);
      const isDebito = /debito|débito|\bd\b$/i.test(lowerText);

      if (isDebito) {
        processInstallments(data.pendingTransaction.amount, data.pendingTransaction.installments, data.pendingTransaction.desc, 'debito');
        setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: null } }));
      } else if (isCredito) {
        processInstallments(data.pendingTransaction.amount, data.pendingTransaction.installments, data.pendingTransaction.desc, 'credito');
        setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: null } }));
      } else {
        addBotMessage("Não entendi. Foi no débito (d) ou crédito (c)?");
      }
      return;
    }

    // Investment Rescue
    if (lowerText.includes('tirei') || lowerText.includes('resgatei') || lowerText.includes('investimento')) {
      const amountMatch = userText.match(/(?:R\$)?\s*(\d+(?:[.,]\d{1,2})?)/);
      if (amountMatch && (lowerText.includes('investimento') || lowerText.includes('resgate'))) {
        const amount = parseFloat(amountMatch[1].replace(',', '.'));
        setMonthlyData(prev => {
          const m = { ...prev[monthKey] };
          m.debitBalance += amount;
          m.investmentsRescued = (m.investmentsRescued || 0) + amount;
          m.transactions = [{ id: Date.now(), type: 'resgate', amount, desc: 'Resgate de Investimento', time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), date: new Date().toLocaleDateString('pt-BR') }, ...m.transactions];
          return { ...prev, [monthKey]: m };
        });
        addBotMessage(`📈 Feito! Resgatei ${formatCurrency(amount)} dos seus investimentos e joguei no seu Débito.`);
        return;
      }
    }

    // Incoming money
    if (lowerText.includes('recebi') || lowerText.includes('salario') || lowerText.includes('salário') || lowerText.includes('entrada')) {
      const amountMatch = userText.match(/(?:R\$)?\s*(\d+(?:[.,]\d{1,2})?)/);
      if (amountMatch) {
        const amount = parseFloat(amountMatch[1].replace(',', '.'));
        setMonthlyData(prev => {
          const m = { ...prev[monthKey] };
          m.debitBalance += amount;
          m.transactions = [{ id: Date.now(), type: 'receita', amount, desc: 'Entrada de Dinheiro', time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), date: new Date().toLocaleDateString('pt-BR') }, ...m.transactions];
          return { ...prev, [monthKey]: m };
        });
        addBotMessage(`🎉 Show! Adicionei ${formatCurrency(amount)} ao seu Débito.`);
        return;
      }
    }

    // Normal Transaction
    const amountMatch = userText.match(/(?:R\$)?\s*(\d+(?:[.,]\d{1,2})?)/);
    
    if (amountMatch) {
      const amount = parseFloat(amountMatch[1].replace(',', '.'));
      let desc = userText.replace(amountMatch[0], '').trim();
      
      let installments = 1;
      const installmentMatch = desc.match(/em\s*(\d+)\s*x|\/(\d+)/i);
      if (installmentMatch) {
        installments = parseInt(installmentMatch[1] || installmentMatch[2]);
        desc = desc.replace(installmentMatch[0], '').trim();
      }

      const isCredito = /credito|crédito|\bc\b$/i.test(lowerText);
      const isDebito = /debito|débito|\bd\b$/i.test(lowerText);

      desc = desc.replace(/credito|crédito|debito|débito|\bc\b$|\bd\b$/gi, '').trim() || 'Diversos';
      const firstParcelValue = amount / installments;

      if (isCredito) {
        if (data.creditSpent + firstParcelValue > creditLimit) {
          setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: { amount, desc, account: 'credito', installments, confirmLimit: true } } }));
          addBotMessage(`⚠️ Aviso: Esse gasto vai ultrapassar o limite do seu cartão de crédito (R$ 1.800). Deseja registrar mesmo assim? (Sim/Não)`);
        } else {
          processInstallments(amount, installments, desc, 'credito');
        }
      } else if (isDebito) {
        processInstallments(amount, installments, desc, 'debito');
      } else {
        setMonthlyData(prev => ({ ...prev, [monthKey]: { ...prev[monthKey], pendingTransaction: { amount, desc, installments } } }));
        addBotMessage(`Você gastou ${formatCurrency(amount)} com "${desc}". Foi no Débito (d) ou no Crédito (c)?`);
      }
    } else {
      addBotMessage("Não consegui identificar o valor. Tente algo como 'Pizza 45 c' ou 'Celular 1000 em 5x c'.");
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') handleSend();
  };

  const handlePrevMonth = () => setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));

  // Debts
  const handleAddDebt = () => {
    if (!newDebtName.trim() || !newDebtValue.trim()) return;
    const amount = parseFloat(newDebtValue.replace(',', '.'));
    if (isNaN(amount)) return;
    setDebts([{ id: Date.now(), name: newDebtName.trim(), amount, date: new Date().toLocaleDateString('pt-BR') }, ...debts]);
    setNewDebtName('');
    setNewDebtValue('');
  };

  const handlePayDebt = (id) => setDebts(debts.filter(d => d.id !== id));

  // History editing
  const startEditing = (tx) => {
    setEditingTxId(tx.id);
    setEditDesc(tx.desc);
  };

  const saveEditing = (txId) => {
    if (!editDesc.trim()) { setEditingTxId(null); return; }
    setMonthlyData(prev => {
      const m = { ...prev[monthKey] };
      m.transactions = m.transactions.map(t => t.id === txId ? { ...t, desc: editDesc.trim() } : t);
      return { ...prev, [monthKey]: m };
    });
    setEditingTxId(null);
  };

  const creditProgress = Math.min((data.creditSpent / creditLimit) * 100, 100);

  // Analytics
  let totalEntradas = 0;
  let totalSaidasDebito = 0;
  
  data.transactions.forEach(tx => {
    if (tx.type === 'receita') totalEntradas += tx.amount;
    if (tx.type === 'debito') totalSaidasDebito += tx.amount;
  });

  const percentGasto = totalEntradas > 0 ? (totalSaidasDebito / totalEntradas) * 100 : (totalSaidasDebito > 0 ? 100 : 0);
  const healthColor = percentGasto > 90 ? 'var(--danger)' : (percentGasto > 70 ? 'orange' : 'var(--success)');

  return (
    <div className="app-container">
      <div className="top-nav">
        <button className="menu-btn" onClick={() => setIsSidebarOpen(true)}>
          <Menu size={24} />
        </button>
        <div className="month-selector">
          <button className="nav-arrow" onClick={handlePrevMonth}><ChevronLeft size={20} /></button>
          <span>{formatMonthDisplay(currentDate)}</span>
          <button className="nav-arrow" onClick={handleNextMonth}><ChevronRight size={20} /></button>
        </div>
        <div style={{ width: 24 }}></div>
      </div>

      <div className={`sidebar-overlay ${isSidebarOpen ? 'open' : ''}`} onClick={() => setIsSidebarOpen(false)}></div>
      <div className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header" style={{ fontFamily: 'monospace', letterSpacing: '2px', color: 'var(--text-main)' }}>
          FLUXO<span style={{ color: 'var(--primary)' }}>.</span>
        </div>
        <div className="sidebar-menu">
          <div className={`menu-item ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => { setActiveTab('chat'); setIsSidebarOpen(false); }}>
            <MessageSquare size={20} /> Assistente
          </div>
          <div className={`menu-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => { setActiveTab('history'); setIsSidebarOpen(false); }}>
            <List size={20} /> Histórico
          </div>
          <div className={`menu-item ${activeTab === 'debts' ? 'active' : ''}`} onClick={() => { setActiveTab('debts'); setIsSidebarOpen(false); }}>
            <Users size={20} /> A Receber
          </div>
        </div>
      </div>

      {activeTab !== 'debts' && (
        <div className="dashboard">
          <div className="card debit">
            <div className="card-title">
              <Wallet size={14} color="var(--success)" />
              Meu Débito
            </div>
            <div className="card-value">{formatCurrency(data.debitBalance)}</div>
          </div>
          <div className="card">
            <div className="card-title">
              <CreditCard size={14} color="var(--primary)" />
              Crédito
            </div>
            <div className="card-value">{formatCurrency(data.creditSpent)}</div>
            <div className="card-limit">Limite: {formatCurrency(creditLimit)}</div>
            <div className="progress-bar-bg">
              <div className="progress-bar-fill" style={{ width: `${creditProgress}%`, backgroundColor: creditProgress > 90 ? 'var(--danger)' : 'var(--primary)' }}></div>
            </div>
          </div>
          {data.investmentsRescued > 0 && (
            <div style={{ width: '100%', textAlign: 'center', fontSize: '0.8rem', color: 'var(--accent)', marginTop: '-4px' }}>
              ✦ {formatCurrency(data.investmentsRescued)} resgatados de investimentos
            </div>
          )}
        </div>
      )}

      <div className="main-area">
        {activeTab === 'chat' && (
          <div className="chat-tab">
            {data.messages.map((msg) => (
              <div key={msg.id} className={`message ${msg.sender}`}>
                <div className="message-bubble" style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
                <div className="message-time">{msg.time}</div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}

        {activeTab === 'history' && (
          <div className="history-tab">
            <div className="analytics-panel">
              <div className="analytics-row">
                <div className="analytics-col">
                  <span className="analytics-label">Entradas</span>
                  <span className="analytics-value green">{formatCurrency(totalEntradas)}</span>
                </div>
                <div className="analytics-col" style={{ textAlign: 'right' }}>
                  <span className="analytics-label">Débito Gasto</span>
                  <span className="analytics-value red">{formatCurrency(totalSaidasDebito)}</span>
                </div>
              </div>
              <div className="health-bar-container">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  <span>Saúde da Conta Corrente</span>
                  <span>{percentGasto.toFixed(0)}% Utilizado</span>
                </div>
                <div className="health-bar-bg">
                  <div className="health-bar-fill" style={{ width: `${Math.min(percentGasto, 100)}%`, backgroundColor: healthColor }}></div>
                </div>
              </div>
            </div>

            {data.transactions.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '20px' }}>Nenhuma transação neste mês ainda.</div>
            ) : (
              data.transactions.map((tx) => (
                <div key={tx.id} className={`history-item ${tx.type}`} onClick={() => { if(editingTxId !== tx.id) startEditing(tx); }} style={{ cursor: 'pointer' }}>
                  <div className="hi-info">
                    {editingTxId === tx.id ? (
                      <input 
                        autoFocus
                        value={editDesc}
                        onChange={e => setEditDesc(e.target.value)}
                        onBlur={() => saveEditing(tx.id)}
                        onKeyPress={e => e.key === 'Enter' && saveEditing(tx.id)}
                        style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid var(--primary)', color: 'white', padding: '4px 8px', borderRadius: '4px', outline: 'none', fontSize: '0.95rem' }}
                      />
                    ) : (
                      <div className="hi-desc">{tx.desc}</div>
                    )}
                    <div className="hi-meta">
                      <span>{tx.date} às {tx.time}</span>
                      <span style={{ textTransform: 'capitalize' }}>• {tx.type}</span>
                    </div>
                  </div>
                  <div className="hi-amount" style={{ color: tx.type === 'receita' ? 'var(--success)' : 'inherit' }}>
                    {tx.type === 'receita' ? '+' : '-'} {formatCurrency(tx.amount)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'debts' && (
          <div className="debt-tab">
            <div className="debt-form">
              <h3>Adicionar Devedor</h3>
              <div className="debt-input-row">
                <input type="text" className="debt-input" placeholder="Nome (ex: João)" value={newDebtName} onChange={(e) => setNewDebtName(e.target.value)} />
                <input type="text" className="debt-input value" placeholder="R$ 50" value={newDebtValue} onChange={(e) => setNewDebtValue(e.target.value)} />
              </div>
              <button className="btn-add-debt" onClick={handleAddDebt} disabled={!newDebtName.trim() || !newDebtValue.trim()}>
                <Plus size={18} /> Adicionar
              </button>
            </div>
            <div className="debt-list">
              {debts.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '10px' }}>Ninguém te deve nada no momento. 🎉</div>
              ) : (
                debts.map(debt => (
                  <div key={debt.id} className="debt-item">
                    <div className="debt-info">
                      <div className="debt-name">{debt.name}</div>
                      <div className="debt-amount">{formatCurrency(debt.amount)}</div>
                      <div className="debt-date">Registrado em {debt.date}</div>
                    </div>
                    <button className="btn-pay" onClick={() => handlePayDebt(debt.id)}>
                      <CheckCircle size={16} /> Pago
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {activeTab === 'chat' && (
        <div className="chat-input-container">
          <input type="text" className="chat-input" placeholder="Ex: Tênis 300 em 3x c" value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyPress={handleKeyPress} />
          <button className="send-button" onClick={handleSend} disabled={!inputValue.trim()}>
            <Send size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
