import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ArrowDownLeft, ArrowUpRight, Loader2, Plus, Trash2 } from 'lucide-react';
import { Badge, EmptyState, Modal, PageHeader, ProgressBar } from '@/components/ui';
import { Select } from '@/components/Select';
import { DateField } from '@/components/DateTimePickers';
import { naira } from '@/lib/constants';
import { fmtDate, monthRange, MONTHS, today } from '@/lib/dates';
import { annualSavingsProgress, monthlySavings, savingsTotals } from '@/lib/stats';
import { db, saveSettings, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { Row } from '@/lib/types';

export function Finance() {
  const data = useData();
  const settings = useSettings();
  const t = today();
  const curMonth = Number(t.slice(5, 7));
  const mRange = monthRange(2027, curMonth);

  const account = data.financial_accounts[0];
  const annualGoal = data.financial_goals.find((g) => g.kind === 'savings');
  const dedicatedGoals = useMemo(() => data.financial_goals.filter((g) => g.kind !== 'savings'), [data.financial_goals]);

  const [txModal, setTxModal] = useState<'deposit' | 'withdrawal' | null>(null);
  const [txForm, setTxForm] = useState({ tx_date: t, amount: '', goal_id: '', note: '' });
  const [txFilter, setTxFilter] = useState<'all' | 'deposit' | 'withdrawal'>('all');
  const [editGoal, setEditGoal] = useState<Partial<Row> | null>(null);
  const [targetModal, setTargetModal] = useState<{ monthly: string; annual: string } | null>(null);
  const [savingTargets, setSavingTargets] = useState(false);
  const [savingTx, setSavingTx] = useState(false);
  const [savingFinGoal, setSavingFinGoal] = useState(false);

  useEffect(() => {
    ui.setFabAction(() => setTxModal('deposit'));
    return () => ui.setFabAction(null);
  }, []);

  const allTotals = useMemo(() => savingsTotals(data), [data]);
  const totalBalance = allTotals.net;
  const monthStats = useMemo(() => savingsTotals(data, { from: mRange.from, to: mRange.to }), [data, mRange]);
  const annualStats = useMemo(() => annualSavingsProgress(data, settings), [data, settings]);
  const monthlyTarget = Number(settings?.savings?.monthly ?? 0);
  const annualTarget = Number(settings?.savings?.annual ?? 0);
  const monthPct = monthlyTarget > 0 ? Math.max(0, Math.min(100, Math.round((monthStats.net / monthlyTarget) * 100))) : 0;

  const unallocatedBalance = useMemo(() => savingsTotals(data, { goalId: null }).net + (annualGoal ? savingsTotals(data, { goalId: annualGoal.id }).net : 0), [data, annualGoal]);

  const byMonth = useMemo(() => monthlySavings(data, 2027), [data]);
  const history = useMemo(
    () =>
      [...data.savings_transactions]
        .filter((tx) => txFilter === 'all' || tx.type === txFilter)
        .sort((a, b) => b.tx_date.localeCompare(a.tx_date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')),
    [data.savings_transactions, txFilter],
  );

  async function saveTargets(e: React.FormEvent) {
    e.preventDefault();
    if (!targetModal || savingTargets) return;
    setSavingTargets(true);
    try {
      await saveSettings({
        savings: {
          ...settings?.savings,
          monthly: Math.max(0, Number(targetModal.monthly || 0)),
          annual: Math.max(0, Number(targetModal.annual || 0)),
        },
      });
      setTargetModal(null);
      toast('Finance targets updated', { tone: 'success' });
    } finally {
      setSavingTargets(false);
    }
  }

  async function submitTx(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !txModal || savingTx) return;
    const amt = Number(txForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast('Enter an amount greater than 0', { tone: 'error' });
      return;
    }
    setSavingTx(true);
    try {
      const ok = await db.insert('savings_transactions', {
        account_id: account.id,
        goal_id: txForm.goal_id || null,
        tx_date: txForm.tx_date || t,
        type: txModal,
        amount: amt,
        note: txForm.note || null,
      });
      if (ok) {
        setTxModal(null);
        setTxForm({ tx_date: t, amount: '', goal_id: '', note: '' });
        toast(txModal === 'deposit' ? 'Deposit recorded' : 'Withdrawal recorded', { tone: 'success' });
      }
    } finally {
      setSavingTx(false);
    }
  }

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!editGoal?.name?.trim() || savingFinGoal) return;
    setSavingFinGoal(true);
    try {
      const payload = {
        name: editGoal.name.trim(),
        kind: editGoal.kind || 'other',
        target_amount: editGoal.target_amount ? Number(editGoal.target_amount) : null,
        target_date: editGoal.target_date || null,
        is_alternative: !!editGoal.is_alternative,
        notes: editGoal.notes || null,
      };
      const ok = editGoal.id ? await db.update('financial_goals', editGoal.id, payload) : await db.insert('financial_goals', payload);
      if (ok) {
        setEditGoal(null);
        toast(editGoal.id ? 'Financial goal updated' : 'Financial goal added', { tone: 'success' });
      }
    } finally {
      setSavingFinGoal(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance"
        subtitle="Track income, expenses, savings, and personal financial goals"
        actions={
          <>
            <button type="button" onClick={() => setTargetModal({ monthly: String(monthlyTarget || ''), annual: String(annualTarget || '') })} className="btn-secondary text-xs">
              Targets
            </button>
            <button type="button" onClick={() => { setTxForm({ tx_date: t, amount: '', goal_id: '', note: '' }); setTxModal('withdrawal'); }} className="btn-secondary text-xs">
              <ArrowUpRight className="w-3.5 h-3.5" /> Expense
            </button>
            <button type="button" onClick={() => { setTxForm({ tx_date: t, amount: '', goal_id: '', note: '' }); setTxModal('deposit'); }} className="btn-primary inline-flex text-xs">
              <Plus className="w-4 h-4" /> Income
            </button>
          </>
        }
      />

      {/* Top Income, Expenses & Balance Summary */}
      <div className="grid sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-sub">
            <span>Net balance</span>
            <Icon icon="solar:wallet-money-bold-duotone" className="w-4 h-4 text-ink" />
          </div>
          <p className="text-xl sm:text-2xl font-semibold text-ink">{naira(totalBalance)}</p>
          <p className="text-[11px] text-sub">
            In {naira(allTotals.deposits)} · Out {naira(allTotals.withdrawals)}
          </p>
        </div>

        <div className="card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-sub">
            <span>{MONTHS[curMonth - 1]} net</span>
            {monthlyTarget > 0 ? (
              <span>Target {naira(monthlyTarget)}</span>
            ) : (
              <button type="button" onClick={() => setTargetModal({ monthly: '', annual: String(annualTarget || '') })} className="underline hover:text-ink">
                Set target
              </button>
            )}
          </div>
          <p className="text-xl sm:text-2xl font-semibold text-ink">{naira(monthStats.net)}</p>
          {monthlyTarget > 0 ? (
            <>
              <ProgressBar value={monthPct} className="h-1.5" />
              <p className="text-[11px] text-sub">{monthPct}% of monthly target</p>
            </>
          ) : (
            <p className="text-[11px] text-sub">In {naira(monthStats.deposits)} · Out {naira(monthStats.withdrawals)}</p>
          )}
        </div>

        <div className="card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-sub">
            <span>2027 net savings</span>
            {annualTarget > 0 ? (
              <span>Target {naira(annualTarget)}</span>
            ) : (
              <button type="button" onClick={() => setTargetModal({ monthly: String(monthlyTarget || ''), annual: '' })} className="underline hover:text-ink">
                Set target
              </button>
            )}
          </div>
          <p className="text-xl sm:text-2xl font-semibold text-ink">{naira(annualStats.net)}</p>
          {annualTarget > 0 ? (
            <>
              <ProgressBar value={annualStats.pct} className="h-1.5" />
              <p className="text-[11px] text-sub">{annualStats.pct}% of {naira(annualTarget)} target</p>
            </>
          ) : (
            <p className="text-[11px] text-sub">General balance: {naira(unallocatedBalance)}</p>
          )}
        </div>
      </div>

      {/* Dedicated Financial Goals (Car, Gold & Custom) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Financial goals</h2>
          <button
            type="button"
            onClick={() => setEditGoal({ name: '', kind: 'other', target_amount: '', target_date: '', is_alternative: false, notes: '' })}
            className="btn-secondary text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New goal
          </button>
        </div>

        {dedicatedGoals.length === 0 ? (
          <EmptyState
            variant="finance"
            title="No financial goals yet"
            hint="Create custom savings funds or purchase targets whenever you want."
            action={
              <button
                type="button"
                onClick={() => setEditGoal({ name: '', kind: 'other', target_amount: '', target_date: '', is_alternative: false, notes: '' })}
                className="btn-primary text-xs"
              >
                + New goal
              </button>
            }
          />
        ) : (
        <div className="grid md:grid-cols-2 gap-3.5 sm:gap-4">
          {dedicatedGoals.map((g) => {
            const bal = savingsTotals(data, { goalId: g.id }).net;
            const iconName = g.kind === 'car' ? 'solar:wheel-bold-duotone' : g.kind === 'gold' ? 'solar:coins-bold-duotone' : 'solar:target-bold-duotone';
            const remaining = g.target_amount ? naira(Math.max(0, Number(g.target_amount) - bal)) : 'Set target';
            return (
              <div key={g.id} className="card p-4 sm:p-5 space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center shrink-0">
                      <Icon icon={iconName} className="w-4 h-4 text-ink" />
                    </div>
                    <h3 className="text-sm font-semibold text-ink truncate">{g.name}</h3>
                    {g.is_alternative && <Badge>Alternative</Badge>}
                  </div>
                  <button type="button" onClick={() => setEditGoal(g)} className="btn-secondary text-xs shrink-0">Edit</button>
                </div>

                {g.notes && <p className="text-xs text-sub">{g.notes}</p>}

                <div className="grid grid-cols-3 gap-2 text-xs bg-canvas rounded-xl p-3 border border-line/60">
                  <div><p className="text-sub font-normal">Balance</p><p className="font-semibold text-ink mt-0.5">{naira(bal)}</p></div>
                  <div><p className="text-sub font-normal">Target</p><p className="font-semibold text-ink mt-0.5">{g.target_amount ? naira(g.target_amount) : '—'}</p></div>
                  <div><p className="text-sub font-normal">Remaining</p><p className="font-semibold text-ink mt-0.5">{remaining}</p></div>
                </div>

                {g.target_amount && (
                  <ProgressBar value={(bal / Number(g.target_amount)) * 100} className="h-1.5" />
                )}

                <div className="flex items-center justify-between text-xs text-sub pt-0.5">
                  <span>{g.target_date ? `Target: ${fmtDate(g.target_date, 'd MMM yyyy')}` : 'Ring-fenced fund'}</span>
                  <button
                    type="button"
                    onClick={() => { setTxForm({ tx_date: t, amount: '', goal_id: g.id, note: '' }); setTxModal('deposit'); }}
                    className="font-medium text-ink hover:underline"
                  >
                    + Allocate deposit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Monthly Breakdown & Notes */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Income &amp; expenses</h2>
            <div className="flex items-center gap-1 bg-muted/70 p-1 rounded-full text-xs">
              {(['all', 'deposit', 'withdrawal'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxFilter(f)}
                  className={`px-3 py-1 rounded-full transition ${
                    txFilter === f ? 'bg-ink text-surface font-medium' : 'text-sub hover:text-ink'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'deposit' ? 'Income' : 'Expenses'}
                </button>
              ))}
            </div>
          </div>
          {history.length === 0 ? (
            <EmptyState variant="finance" title="No transactions yet" hint="Record income, deposits, or expenses to track your cash flow." />
          ) : (
            <div className="divide-y divide-line/60">
              {history.map((tx) => {
                const g = data.financial_goals.find((x) => x.id === tx.goal_id);
                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${tx.type === 'deposit' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                        {tx.type === 'deposit' ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-ink truncate">{tx.note || (tx.type === 'deposit' ? 'Income' : 'Expense')}</p>
                        <p className="text-[11px] text-sub">{fmtDate(tx.tx_date, 'd MMM yyyy')}{g ? ` · ${g.name}` : ' · General'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-semibold ${tx.type === 'deposit' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {tx.type === 'deposit' ? '+' : '−'}{naira(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          ui.askConfirm({
                            title: 'Delete transaction?',
                            message: `Are you sure you want to delete this ${tx.type === 'deposit' ? 'income' : 'expense'} entry (${naira(tx.amount)})?`,
                            onConfirm: async () => {
                              await db.remove('savings_transactions', tx.id);
                              toast('Transaction deleted');
                            },
                          })
                        }
                        className="text-faint hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <h2 className="text-base font-semibold">2027 monthly log</h2>
            <div className="grid grid-cols-3 sm:grid-cols-2 gap-2">
              {byMonth.map((m) => (
                <div key={m.month} className="p-2 rounded-xl bg-canvas border border-line/60 flex items-center justify-between text-xs">
                  <span className="text-sub">{MONTHS[m.month - 1].slice(0, 3)}</span>
                  <span className={m.net >= monthlyTarget ? 'font-semibold text-emerald-700' : 'text-ink'}>{naira(m.net)}</span>
                </div>
              ))}
            </div>
          </div>

          {account && (
            <div className="card p-5 space-y-2">
              <h2 className="text-sm font-semibold">Financial notes</h2>
              <textarea
                rows={4}
                className="field resize-none"
                defaultValue={account.notes ?? ''}
                onBlur={(e) => db.update('financial_accounts', account.id, { notes: e.target.value })}
                placeholder="Notes on savings, car vs gold decision, budgets…"
              />
            </div>
          )}
        </div>
      </div>

      {/* Transaction Modal */}
      <Modal open={!!txModal} onClose={() => !savingTx && setTxModal(null)} title={txModal === 'deposit' ? 'Record income' : 'Record expense'}>
        <form onSubmit={submitTx} className="space-y-3">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface border border-line">
            <button
              type="button"
              onClick={() => setTxModal('deposit')}
              className={`py-1.5 rounded-lg text-xs font-medium transition flex items-center justify-center gap-1.5 ${txModal === 'deposit' ? 'bg-ink text-canvas' : 'text-sub hover:text-ink'}`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> Income
            </button>
            <button
              type="button"
              onClick={() => setTxModal('withdrawal')}
              className={`py-1.5 rounded-lg text-xs font-medium transition flex items-center justify-center gap-1.5 ${txModal === 'withdrawal' ? 'bg-ink text-canvas' : 'text-sub hover:text-ink'}`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> Expense
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><label className="label">Date</label><DateField value={txForm.tx_date} onChange={(v) => setTxForm({ ...txForm, tx_date: v })} /></div>
            <div><label className="label">Amount (₦)</label><input type="number" min={1} className="field" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} /></div>
          </div>
          <div>
            <label className="label">Category / account</label>
            <Select
              value={txForm.goal_id}
              onChange={(v) => setTxForm({ ...txForm, goal_id: v })}
              options={[{ value: '', label: 'General cash flow' }, ...data.financial_goals.map((g) => ({ value: g.id, label: g.name }))]}
            />
          </div>
          <div>
            <label className="label">Description</label>
            <input
              className="field"
              value={txForm.note}
              onChange={(e) => setTxForm({ ...txForm, note: e.target.value })}
              placeholder={txModal === 'deposit' ? 'e.g. Salary, Freelance payment' : 'e.g. Groceries, Transport, Rent'}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModal(null)} className="btn-secondary" disabled={savingTx}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingTx}>
              {savingTx && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingTx ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Financial Goal Modal */}
      <Modal open={!!editGoal} onClose={() => setEditGoal(null)} title={editGoal?.id ? `Edit ${editGoal.name}` : 'New financial goal'}>
        {editGoal && (
          <form onSubmit={saveGoal} className="space-y-3">
            <div><label className="label">Goal name</label><input className="field" required value={editGoal.name ?? ''} onChange={(e) => setEditGoal({ ...editGoal, name: e.target.value })} placeholder="e.g. Emergency fund" /></div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="label">Target amount (₦)</label><input type="number" min={0} className="field" value={editGoal.target_amount ?? ''} onChange={(e) => setEditGoal({ ...editGoal, target_amount: e.target.value })} /></div>
              <div><label className="label">Target date</label><DateField value={editGoal.target_date ?? ''} onChange={(v) => setEditGoal({ ...editGoal, target_date: v })} /></div>
            </div>
            <div><label className="label">Notes</label><textarea rows={3} className="field resize-none" value={editGoal.notes ?? ''} onChange={(e) => setEditGoal({ ...editGoal, notes: e.target.value })} /></div>
            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input type="checkbox" checked={!!editGoal.is_alternative} onChange={(e) => setEditGoal({ ...editGoal, is_alternative: e.target.checked })} />
              Mark as alternative goal
            </label>
            <div className="flex items-center justify-between pt-2">
              {editGoal.id && !['car', 'gold'].includes(editGoal.kind ?? '') ? (
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete financial goal?',
                      message: `Are you sure you want to delete "${editGoal.name}"?`,
                      onConfirm: async () => {
                        await db.remove('financial_goals', editGoal.id!);
                        setEditGoal(null);
                        toast('Goal removed');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditGoal(null)} className="btn-secondary" disabled={savingFinGoal}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={savingFinGoal}>
                  {savingFinGoal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingFinGoal ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
      {/* Optional Targets Modal */}
      <Modal open={!!targetModal} onClose={() => !savingTargets && setTargetModal(null)} title="Savings targets (optional)">
        {targetModal && (
          <form onSubmit={saveTargets} className="space-y-3">
            <p className="text-xs text-sub">Leave at 0 or blank if you prefer tracking income and expenses without fixed targets.</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Monthly target (₦)</label>
                <input type="number" min={0} className="field" disabled={savingTargets} value={targetModal.monthly} onChange={(e) => setTargetModal({ ...targetModal, monthly: e.target.value })} placeholder="0" />
              </div>
              <div>
                <label className="label">Annual target (₦)</label>
                <input type="number" min={0} className="field" disabled={savingTargets} value={targetModal.annual} onChange={(e) => setTargetModal({ ...targetModal, annual: e.target.value })} placeholder="0" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTargetModal(null)} className="btn-secondary" disabled={savingTargets}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingTargets}>
                {savingTargets && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingTargets ? 'Saving…' : 'Save targets'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
