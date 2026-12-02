import React, { useState, useMemo } from 'react';
import { 
  ArrowLeftRight, 
  ArrowUpRight, 
  ArrowDownRight, 
  Search, 
  Filter, 
  Trash2, 
  Pencil,
  PlusCircle, 
  Calendar,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Download
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { RatesService } from '../../services/ratesService';
import { StorageService } from '../../services/storageService';
import { TimeFilter, TransactionType, Transaction, Account, SubFundType, Currency } from '../../types';
import {
  FLOW_FILTER_OPTIONS,
  MONTH_NAMES_LONG,
  MONTH_NAMES_SHORT,
  formatAssignedDateSpan,
  formatDateInputValue,
  getCustomDateRange,
  getDayOffsetFromDateInput,
  getMonthOffset,
  getSinglePeriodRange,
  getWeekOffsetFromDateInput,
  parseLocalDateInput
} from '../../utils/periodUtils';

type HistoryDateMode = 'period' | 'custom' | 'all';

export const TransactionsView: React.FC = () => {
  const { 
    transactions, 
    accounts, 
    categories, 
    rates, 
    deleteTransaction, 
    setIsTxModalOpen,
    setEditingTransaction,
    timeFilter,
    setTimeFilter 
  } = useApp();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [periodOffset, setPeriodOffset] = useState<number>(0);
  const [dateMode, setDateMode] = useState<HistoryDateMode>('period');

  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const now = new Date();
    return formatDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    return formatDateInputValue(new Date());
  });

  const activeRange = useMemo(() => {
    if (dateMode === 'custom') {
      return getCustomDateRange(customStartDate, customEndDate);
    }
    return getSinglePeriodRange(timeFilter, periodOffset);
  }, [dateMode, timeFilter, periodOffset, customStartDate, customEndDate]);

  const assignedDateText = useMemo(() => {
    if (dateMode === 'all') return 'Todo el historial (sin límite de fechas)';
    return formatAssignedDateSpan(activeRange.start, activeRange.end);
  }, [dateMode, activeRange]);

  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    let minYear = currentYear - 4;
    let maxYear = currentYear + 1;
    const activeYear = activeRange.start.getFullYear();
    if (activeYear < minYear) minYear = activeYear;
    if (activeYear > maxYear) maxYear = activeYear;

    transactions.forEach(t => {
      const y = new Date(t.date).getFullYear();
      if (!isNaN(y)) {
        if (y < minYear) minYear = y;
        if (y > maxYear) maxYear = y;
      }
    });

    const years: number[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      years.push(y);
    }
    return years;
  }, [transactions, activeRange]);

  const latestTxDate = useMemo(() => {
    let latest: Date | null = null;
    transactions.forEach(t => {
      const d = new Date(t.date);
      if (!isNaN(d.getTime()) && (!latest || d > latest)) {
        latest = d;
      }
    });
    return latest as Date | null;
  }, [transactions]);

  const handleSelectTimeFilter = (filter: TimeFilter) => {
    setDateMode('period');
    setTimeFilter(filter);
    setPeriodOffset(0);
  };

  const handleEnableCustomMode = () => {
    if (dateMode === 'period') {
      setCustomStartDate(formatDateInputValue(activeRange.start));
      setCustomEndDate(formatDateInputValue(activeRange.end));
    }
    setDateMode('custom');
  };

  const handleCustomStartChange = (val: string) => {
    if (!parseLocalDateInput(val)) return;
    setCustomStartDate(val);
    if (val > customEndDate) {
      setCustomEndDate(val);
    }
  };

  const handleCustomEndChange = (val: string) => {
    if (!parseLocalDateInput(val)) return;
    setCustomEndDate(val);
    if (val < customStartDate) {
      setCustomStartDate(val);
    }
  };

  const applyCustomPresetDays = (daysBack: number) => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack);
    setCustomStartDate(formatDateInputValue(start));
    setCustomEndDate(formatDateInputValue(today));
    setDateMode('custom');
  };

  const applyCustomCurrentMonth = () => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    setCustomStartDate(formatDateInputValue(start));
    setCustomEndDate(formatDateInputValue(today));
    setDateMode('custom');
  };

  // Memoized running balance impacts across all transactions in history
  const balanceImpacts = useMemo(() => {
    return StorageService.computeRunningBalanceImpacts(transactions, accounts);
  }, [transactions, accounts]);

  const getAccountSubFundLabel = (acc?: Account | null, subFund?: SubFundType) => {
    if (!acc) return 'Cuenta';
    if (acc.type === 'bank_ves') {
      if (subFund === 'digital_usd') return `${acc.name} ($ Digitales)`;
      if (subFund === 'physical_usd') return `${acc.name} ($ Físicos)`;
      return `${acc.name} (Bs)`;
    }
    return acc.name;
  };

  const getSubFundCurrency = (acc?: Account | null, subFund?: SubFundType): Currency => {
    if (subFund === 'digital_usd' || subFund === 'physical_usd') return 'USD';
    if (subFund === 'ves') return 'VES';
    return acc?.currency || 'USD';
  };

  // Helper for safe date display
  const formatTxDate = (dateVal: string | undefined | null) => {
    if (!dateVal) return 'Sin fecha';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return 'Sin fecha';
      return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return 'Sin fecha';
    }
  };

  // Filter transactions
  const filteredList = useMemo(() => {
    return transactions.filter(t => {
      // Search query filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchCat = (t.categoryName || '').toLowerCase().includes(q);
        const matchNote = (t.note || '').toLowerCase().includes(q);
        if (!matchCat && !matchNote) return false;
      }

      // Type filter
      if (typeFilter !== 'all' && t.type !== typeFilter) {
        return false;
      }

      // Account filter
      if (selectedAccount !== 'all' && t.accountId !== selectedAccount && t.toAccountId !== selectedAccount) {
        return false;
      }

      // Time period filter
      if (dateMode === 'all') return true;
      const txDate = new Date(t.date);
      if (isNaN(txDate.getTime())) return false;
      return txDate >= activeRange.start && txDate <= activeRange.end;
    }).sort((a, b) => {
      // Orden estrictamente descendente: el último movimiento registrado sale de primero
      const timeB = new Date(b.date || b.createdAt || 0).getTime();
      const timeA = new Date(a.date || a.createdAt || 0).getTime();
      if (timeB !== timeA) return timeB - timeA;
      const createdB = new Date(b.createdAt || 0).getTime();
      const createdA = new Date(a.createdAt || 0).getTime();
      return createdB - createdA;
    });
  }, [transactions, search, typeFilter, selectedAccount, dateMode, activeRange]);

  const handleDelete = (id: string, concept: string) => {
    if (window.confirm(`¿Estás seguro de eliminar el movimiento "${concept}"? El saldo de la cuenta será recalculado automáticamente.`)) {
      deleteTransaction(id);
    }
  };

  const handleEdit = (tx: Transaction) => {
    setEditingTransaction(tx);
    setIsTxModalOpen(true);
  };

  const handleExportCsv = () => {
    if (filteredList.length === 0) return;
    const headers = ['Fecha', 'Tipo', 'Categoría', 'Cuenta Origen', 'Cuenta Destino', 'Monto', 'Moneda', 'Monto USD (USDT)', 'Nota'];
    const rows = filteredList.map(t => {
      const acc = accounts.find(a => a.id === t.accountId)?.name || '';
      const toAcc = t.toAccountId ? accounts.find(a => a.id === t.toAccountId)?.name : '';
      const valUsd = RatesService.convert(t.amount, t.currency, 'USD', 'USDT', rates);
      return [
        new Date(t.date).toLocaleString('es-VE'),
        t.type,
        t.categoryName,
        acc,
        toAcc || '',
        t.amount,
        t.currency,
        valUsd,
        `"${t.note || ''}"`
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `movimientos_finanzas_vzla_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ArrowLeftRight className="w-6 h-6 text-emerald-500" />
            Historial de Movimientos
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Auditoría de ingresos, gastos y cambios de divisas
          </p>
        </div>

        <div className="flex items-center gap-2">
          {filteredList.length > 0 && (
            <button
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-750 flex items-center gap-1.5 transition-colors"
              title="Exportar movimientos a CSV"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>
          )}

          <button
            onClick={() => setIsTxModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5 active:scale-95 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Registrar Movimiento</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        
        {/* Search Bar & Account Select */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por categoría, nota o concepto..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <select
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Todas las cuentas</option>
              {accounts.map(acc => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Movement Type & Time Period Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          
          {/* Movement Type Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 text-xs font-semibold">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'expense', label: 'Egresos' },
              { id: 'income', label: 'Ingresos' },
              { id: 'transfer', label: 'Cambios/Transf.' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setTypeFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  typeFilter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Time Filter Pills */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold self-start sm:self-auto">
            {FLOW_FILTER_OPTIONS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTimeFilter(key)}
                className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                  dateMode === 'period' && timeFilter === key
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleEnableCustomMode}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap flex items-center gap-1 ${
                dateMode === 'custom'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>Personalizado</span>
            </button>
            <button
              type="button"
              onClick={() => setDateMode('all')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                dateMode === 'all'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todo
            </button>
          </div>

        </div>

        {/* Submenu de Filtro de Fechas (muestra siempre qué fechas están asignadas) */}
        <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2.5">
          {/* Active Assigned Range Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-bold">
                <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Fechas asignadas: {assignedDateText}</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                ({filteredList.length} {filteredList.length === 1 ? 'movimiento' : 'movimientos'})
              </span>
            </div>

            {dateMode === 'period' && (
              <button
                type="button"
                onClick={handleEnableCustomMode}
                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                <Filter className="w-3 h-3" />
                <span>Personalizar rango</span>
              </button>
            )}
          </div>

          {dateMode === 'period' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-white dark:bg-slate-900 rounded-xl p-0.5 border border-slate-200 dark:border-slate-700 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setPeriodOffset(prev => prev - 1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-all"
                    title="Período anterior"
                    aria-label="Período anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 min-w-[130px] text-center select-none">
                    {activeRange.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPeriodOffset(prev => prev + 1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-all"
                    title="Período siguiente"
                    aria-label="Período siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {periodOffset !== 0 && (
                  <button
                    type="button"
                    onClick={() => setPeriodOffset(0)}
                    className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-all"
                    title="Volver al período actual"
                  >
                    Actual
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {(timeFilter === 'daily' || timeFilter === 'weekly') && (
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
                    <span>{timeFilter === 'daily' ? 'Elegir día:' : 'Semana del:'}</span>
                    <input
                      type="date"
                      value={formatDateInputValue(activeRange.start)}
                      onChange={(e) => {
                        const nextOffset = timeFilter === 'daily'
                          ? getDayOffsetFromDateInput(e.target.value)
                          : getWeekOffsetFromDateInput(e.target.value);
                        if (nextOffset !== null) setPeriodOffset(nextOffset);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 dark:[color-scheme:dark] text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </label>
                )}

                {timeFilter === 'monthly' && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Seleccionar mes"
                      value={activeRange.start.getMonth()}
                      onChange={(e) => {
                        const monthIdx = Number(e.target.value);
                        setPeriodOffset(getMonthOffset(activeRange.start.getFullYear(), monthIdx));
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {MONTH_NAMES_LONG.map((mName, idx) => (
                        <option key={mName} value={idx}>{mName}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Seleccionar año"
                      value={activeRange.start.getFullYear()}
                      onChange={(e) => {
                        const yearVal = Number(e.target.value);
                        setPeriodOffset(getMonthOffset(yearVal, activeRange.start.getMonth()));
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {availableYears.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                )}

                {timeFilter === 'yearly' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Año:</span>
                    <select
                      aria-label="Seleccionar año"
                      value={activeRange.start.getFullYear()}
                      onChange={(e) => {
                        const yearVal = Number(e.target.value);
                        setPeriodOffset(yearVal - new Date().getFullYear());
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {availableYears.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}

          {dateMode === 'custom' && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                  <span>Desde:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate}
                    onChange={(e) => handleCustomStartChange(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 dark:[color-scheme:dark] text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                  <span>Hasta:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate}
                    onChange={(e) => handleCustomEndChange(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 dark:[color-scheme:dark] text-slate-900 dark:text-white text-xs font-semibold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyCustomPresetDays(0)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => applyCustomPresetDays(6)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors"
                >
                  Últ. 7 días
                </button>
                <button
                  type="button"
                  onClick={() => applyCustomPresetDays(29)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors"
                >
                  Últ. 30 días
                </button>
                <button
                  type="button"
                  onClick={applyCustomCurrentMonth}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors"
                >
                  Este mes
                </button>
              </div>
            </div>
          )}

          {dateMode === 'all' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] text-slate-600 dark:text-slate-400">
                Visualizando todos los registros guardados sin restricción de calendario.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectTimeFilter('monthly')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50"
                >
                  Volver al mes actual
                </button>
                <button
                  type="button"
                  onClick={handleEnableCustomMode}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20"
                >
                  Elegir fechas
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Movements Table / List */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="text-center py-12 space-y-3">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              No se encontraron movimientos para <span className="font-bold text-slate-900 dark:text-white">{assignedDateText}</span>.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {transactions.length > 0 && dateMode !== 'all' && (
                <>
                  {latestTxDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateMode('period');
                        setTimeFilter('monthly');
                        setPeriodOffset(getMonthOffset(latestTxDate.getFullYear(), latestTxDate.getMonth()));
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs border border-slate-200 dark:border-slate-700"
                    >
                      Ir a {MONTH_NAMES_SHORT[latestTxDate.getMonth()]} {latestTxDate.getFullYear()}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDateMode('all')}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs border border-slate-200 dark:border-slate-700"
                  >
                    Ver todo el historial ({transactions.length})
                  </button>
                </>
              )}
              <button
                onClick={() => setIsTxModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-md"
              >
                Registrar Nuevo Movimiento
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredList.map((tx) => {
              const account = accounts.find(a => a.id === tx.accountId);
              const toAccount = tx.toAccountId ? accounts.find(a => a.id === tx.toAccountId) : null;
              const isIncome = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const impact = balanceImpacts.get(tx.id);

              return (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3 group">
                  <div className="flex items-center gap-3">
                    <div className={`p-3 rounded-2xl shrink-0 ${
                      isIncome 
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400' 
                        : isTransfer 
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                    }`}>
                      {isIncome ? <ArrowUpRight className="w-5 h-5" /> : isTransfer ? <ArrowLeftRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {tx.categoryName || 'General'}
                        </span>
                        {tx.note && (
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 hidden sm:inline italic">
                            "{tx.note}"
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {account?.name}
                        </span>
                        {toAccount && (
                          <span className="text-blue-500 font-semibold">
                            → {toAccount.name}
                          </span>
                        )}
                        <span>• {formatTxDate(tx.date)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      {isTransfer && tx.destinationAmount && tx.destinationAmount !== tx.amount ? (
                        <div>
                          <div className="text-xs sm:text-sm font-black text-blue-600 dark:text-blue-400">
                            -{RatesService.formatMoney(tx.amount, tx.currency)} ➔ +{RatesService.formatMoney(tx.destinationAmount, tx.currency === 'USD' ? 'VES' : 'USD')}
                          </div>
                          {impact && (
                            <div className="text-[10px] space-y-0.5 my-0.5 font-semibold">
                              <div className="text-rose-600 dark:text-rose-400">
                                <span className="text-slate-400 font-normal">{getAccountSubFundLabel(account, tx.subFund)}: </span>
                                <span className="line-through opacity-70">{RatesService.formatMoney(impact.accountBalanceBefore, getSubFundCurrency(account, tx.subFund))}</span>
                                <span className="mx-0.5">➔</span>
                                <span className="font-black">{RatesService.formatMoney(impact.accountBalanceAfter, getSubFundCurrency(account, tx.subFund))}</span>
                              </div>
                              {toAccount && (
                                <div className="text-emerald-600 dark:text-emerald-400">
                                  <span className="text-slate-400 font-normal">{getAccountSubFundLabel(toAccount, tx.toSubFund)}: </span>
                                  <span className="line-through opacity-70">{RatesService.formatMoney(impact.toAccountBalanceBefore ?? 0, getSubFundCurrency(toAccount, tx.toSubFund))}</span>
                                  <span className="mx-0.5">➔</span>
                                  <span className="font-black">{RatesService.formatMoney(impact.toAccountBalanceAfter ?? 0, getSubFundCurrency(toAccount, tx.toSubFund))}</span>
                                </div>
                              )}
                            </div>
                          )}
                          {tx.appliedRate ? (
                            <div className="text-[10px] text-slate-500 font-semibold">
                              Tasa: {tx.appliedRate.toLocaleString('es-VE')} Bs/$
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500 font-semibold">
                              Cambio entre cuentas
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div className={`text-xs sm:text-sm font-black ${
                            isIncome 
                              ? 'text-emerald-600 dark:text-emerald-400' 
                              : isTransfer
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}>
                            {isIncome ? '+' : isTransfer ? '⇄ ' : '-'}{RatesService.formatMoney(tx.amount, tx.currency)}
                          </div>
                          {impact && (
                            <div className="text-[10px] text-slate-700 dark:text-slate-300 font-bold leading-tight my-0.5">
                              <span className="text-slate-400 font-normal">Saldo: </span>
                              <span className="line-through text-slate-400 font-normal">
                                {RatesService.formatMoney(impact.accountBalanceBefore, getSubFundCurrency(account, tx.subFund))}
                              </span>
                              <span className="text-slate-400 mx-1">➔</span>
                              <span className={`font-black ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                                {RatesService.formatMoney(impact.accountBalanceAfter, getSubFundCurrency(account, tx.subFund))}
                              </span>
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {tx.currency === 'VES' 
                              ? `≈ $${(tx.amount / (rates.usdt || 1)).toFixed(2)} USD` 
                              : `≈ ${(tx.amount * rates.usdt).toLocaleString('es-VE', { maximumFractionDigits: 0 })} Bs`}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleEdit(tx)}
                      className="p-2 rounded-xl text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
                      title="Editar movimiento"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleDelete(tx.id, tx.categoryName)}
                      className="p-2 rounded-xl text-slate-600 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      title="Eliminar movimiento y revertir saldo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};
