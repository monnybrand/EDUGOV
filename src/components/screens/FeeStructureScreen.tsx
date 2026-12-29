import React, { useState } from 'react';
import { 
  DollarSign, 
  Plus, 
  CheckCircle2, 
  ArrowLeft, 
  Trash2, 
  Edit3, 
  ShieldCheck, 
  AlertCircle,
  HelpCircle,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FeeStructureItem } from '../../types';
import { buildFeeTermSplit, getAcademicTerms } from '../../lib/schoolSettings';
import { getFeeItemAmountForClass } from '../../lib/feeBilling';

export const FeeStructureScreen: React.FC = () => {
  const { feeStructure, addFeeItem, updateFeeItem, deleteFeeItem, navigateTo, school, t, addNotification } = useApp();
  const academicTerms = getAcademicTerms(school.academicTerms);

  const [activeCategory, setActiveCategory] = useState<'Boarder' | 'Day Scholar'>('Boarder');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemNameSw, setNewItemNameSw] = useState('');
  const [newClassAmounts, setNewClassAmounts] = useState<Record<string, string>>({});
  const [newItemFrequency, setNewItemFrequency] = useState<'Annual' | 'Per Term' | 'Once-off'>('Annual');
  const [isMandatory, setIsMandatory] = useState(true);
  const [appliesTo, setAppliesTo] = useState<FeeStructureItem['appliesTo']>('All');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedClassLevel, setSelectedClassLevel] = useState('');
  const classLevels = Array.from(new Set([
    ...(school.classLevels || []),
    ...(school.classes || []).map(configuration => configuration.name)
  ].map(classLevel => classLevel.trim()).filter(Boolean)));

  // Normalize feeStructure
  const rawItems: any[] = Array.isArray(feeStructure)
    ? feeStructure
    : (feeStructure && typeof feeStructure === 'object')
      ? [
          ...((feeStructure as any).boarderItems || []),
          ...((feeStructure as any).dayScholarItems || [])
        ]
      : [];
  const editingItem = rawItems.find(item => item.id === editingItemId);
  const formClassLevels = Array.from(new Set([
    ...classLevels,
    ...(editingItem?.classLevels || [])
  ]));

  const currentItems = rawItems.filter(item => {
    if (!item) return false;
    const categoryMatches = item.appliesTo === 'All'
      || item.appliesTo === 'Form 4 & 6 Candidates'
      || (activeCategory === 'Boarder' && item.appliesTo === 'Boarders Only')
      || (activeCategory === 'Day Scholar' && item.appliesTo === 'Day Scholars Only')
      || (!item.appliesTo && (activeCategory === 'Boarder'
        ? item.category === 'Boarding' || item.category === 'Tuition'
        : item.category !== 'Boarding'));
    const classMatches = !selectedClassLevel || getFeeItemAmountForClass(item, selectedClassLevel) > 0;
    return categoryMatches && classMatches;
  });

  const currentTotal = currentItems.reduce(
    (total, item) => total + (selectedClassLevel
      ? getFeeItemAmountForClass(item, selectedClassLevel)
      : 0) * (item.frequency === 'Per Term' ? academicTerms.length : 1),
    0
  );

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const classAmountsTzs = Object.fromEntries(Object.entries(newClassAmounts)
      .map(([classLevel, amount]) => [classLevel, Number(amount)])
      .filter(([, amount]) => Number.isSafeInteger(amount) && Number(amount) > 0));
    const itemClasses = Object.keys(classAmountsTzs);
    if (!newItemName.trim() || itemClasses.length === 0) {
      addNotification({ title: 'Fee details required', message: 'Enter a fee name and a positive whole TZS amount for at least one class.', type: 'warning' });
      return;
    }

    setIsSaving(true);
    try {
      const amt = classAmountsTzs[itemClasses[0]];
      const itemData = {
        name: newItemName.trim(),
        nameSw: newItemNameSw.trim() || newItemName.trim(),
        category: appliesTo === 'Boarders Only' ? 'Boarding' : (editingItem?.category || 'Tuition'),
        classLevels: itemClasses,
        classAmountsTzs,
        appliesTo,
        amountTzs: amt,
        frequency: newItemFrequency,
        isMandatory: isMandatory,
        termSplit: buildFeeTermSplit(academicTerms),
        description: newItemName.trim()
      };
      if (editingItemId) {
        await updateFeeItem(editingItemId, itemData);
      } else {
        await addFeeItem(itemData);
      }

      setNewItemName('');
      setNewItemNameSw('');
      setNewClassAmounts({});
      setEditingItemId(null);
      setAppliesTo('All');
      setShowAddModal(false);
      addNotification({
        title: editingItemId ? t('Fee Item Updated', 'Kipengele Kimesasishwa') : t('Fee Item Added', 'Kipengele Kimeongezwa'),
        message: editingItemId
          ? `${newItemName.trim()} updated successfully.`
          : `${newItemName.trim()} applies to ${appliesTo === 'All' ? 'all students' : appliesTo}.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Fee item not saved',
        message: error instanceof Error ? error.message : 'The fee item could not be saved.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditItem = (item: FeeStructureItem) => {
    const itemClasses = item.classLevels?.length ? item.classLevels : classLevels;
    setEditingItemId(item.id);
    setNewItemName(item.name);
    setNewItemNameSw(item.nameSw || '');
    setNewClassAmounts(Object.fromEntries(itemClasses.map(classLevel => [
      classLevel,
      String(getFeeItemAmountForClass(item, classLevel) || '')
    ])));
    setNewItemFrequency(item.frequency || 'Annual');
    setIsMandatory(item.isMandatory !== false);
    setAppliesTo(item.appliesTo || 'All');
    setShowAddModal(true);
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await deleteFeeItem(id);
      addNotification({
        title: t('Fee Item Removed', 'Kipengele Kimefutwa'),
        message: t('Fee item removed successfully.', 'Kipengele kimefutwa kikamilifu.'),
        type: 'info'
      });
    } catch (error) {
      addNotification({
        title: 'Fee item not removed',
        message: error instanceof Error ? error.message : 'The fee item could not be removed.',
        type: 'error'
      });
    }
  };

  const getAmountDueThisTerm = (termId: string, defaultShare: number) => currentItems.reduce((total, item) => {
    if (item.frequency === 'Per Term') return total + (item.amountTzs || 0);
    const savedShare = Number(item.termSplit?.[termId]);
    const share = Number.isFinite(savedShare) && savedShare >= 0 ? savedShare : defaultShare;
    return total + (item.amountTzs || 0) * share / 100;
  }, 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <DollarSign className="w-4 h-4" />
            <span>{school.name || 'School'} • Statutory Fee Configuration</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Fee Structure Configuration & Payment Schedule", "Mpangilio wa Ada na Ratiba ya Malipo")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Configure fees for all students, boarders, day scholars, or Form 4 & 6 candidates.", "Weka ada kwa wanafunzi wote, wa bweni, wa kutwa, au watahiniwa wa Form 4 na 6.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => navigateTo('finance_overview')}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t("Back to Finance", "Rudi Fedha")}</span>
          </button>
          <button
            onClick={() => {
              setEditingItemId(null);
              setNewItemName('');
              setNewItemNameSw('');
              setNewClassAmounts(Object.fromEntries(classLevels.map(classLevel => [classLevel, ''])));
              setNewItemFrequency('Annual');
              setIsMandatory(true);
              setAppliesTo('All');
              setShowAddModal(true);
            }}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Add Fee Item", "Ongeza Kipengele")}</span>
          </button>
        </div>
      </div>

      {/* Category Toggle Ribbon */}
      <div className="flex flex-col gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCategory('Boarder')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeCategory === 'Boarder'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t("Boarding Students (Bweni)", "Wanafunzi wa Bweni")}
          </button>
          <button
            onClick={() => setActiveCategory('Day Scholar')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeCategory === 'Day Scholar'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t("Day Scholars (Kutwa)", "Wanafunzi wa Kutwa")}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-[10px] font-semibold text-slate-500">
            {t('Fee schedule for class', 'Muundo wa ada wa darasa')}
            <select
              value={selectedClassLevel}
              onChange={event => setSelectedClassLevel(event.target.value)}
              className="ml-2 rounded-lg border border-slate-300 bg-white p-2 text-xs font-semibold text-slate-800"
            >
              <option value="">{t('All classes', 'Madarasa yote')}</option>
              {classLevels.map(classLevel => <option key={classLevel} value={classLevel}>{classLevel}</option>)}
            </select>
          </label>
          <div className="text-right pr-2">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {selectedClassLevel ? `${selectedClassLevel} annual total` : 'Select a class to see its annual total'}
            </span>
            <p className="text-base sm:text-lg font-black text-emerald-800 font-mono">
              {selectedClassLevel ? `TZS ${currentTotal.toLocaleString()}` : 'Class-specific'}
            </p>
          </div>
        </div>
      </div>

      {/* Fee Items Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <th className="p-3.5">{t("Fee Item / Purpose", "Kipengele / Sababu")}</th>
                <th className="p-3.5">{t("Swahili Descriptor", "Maelezo ya Kiswahili")}</th>
                <th className="p-3.5 text-center">{t("Billing Frequency", "Mzunguko")}</th>
                <th className="p-3.5 text-center">{t("Requirement", "Uhitaji")}</th>
                <th className="p-3.5">{t("Applies To", "Inawahusu")}</th>
                <th className="p-3.5">{t("Class Amounts (TZS)", "Ada kwa Kila Darasa (TZS)")}</th>
                <th className="p-3.5 text-right">{t("Action", "Kitendo")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(currentItems || []).map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="p-3.5 font-bold text-slate-900">{item.name}</td>
                  <td className="p-3.5 text-slate-600 italic">{item.nameSw}</td>
                  <td className="p-3.5 text-center">
                    <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded-full text-[10px]">
                      {item.frequency}
                    </span>
                  </td>
                  <td className="p-3.5 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                      item.isMandatory ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {item.isMandatory ? 'Mandatory' : 'Optional'}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-700">
                    {item.appliesTo || t('Not set — edit to choose', 'Haijawekwa — hariri kuchagua')}
                  </td>
                  <td className="p-3.5 font-mono font-semibold text-slate-800">
                    {(selectedClassLevel ? [selectedClassLevel] : (item.classLevels?.length ? item.classLevels : classLevels))
                      .filter(classLevel => getFeeItemAmountForClass(item, classLevel) > 0)
                      .map(classLevel => (
                        <div key={classLevel} className="whitespace-nowrap">
                          <span className="text-slate-500">{classLevel}:</span> TZS {getFeeItemAmountForClass(item, classLevel).toLocaleString()}
                        </div>
                      ))}
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      onClick={() => handleEditItem(item)}
                      className="p-1 text-slate-400 hover:text-emerald-700 rounded-md transition-colors"
                      title="Edit Fee Item"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-colors"
                      title="Delete Fee Item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold border-t-2 border-slate-200">
                <td colSpan={5} className="p-3.5 text-slate-700 uppercase">
                  {t("Total Annual Fee (Jumla ya Ada kwa Mwaka)", "Jumla ya Ada kwa Mwaka")}
                </td>
                <td className="p-3.5 text-right font-mono font-black text-emerald-800 text-base">
                  TZS {(currentTotal ?? 0).toLocaleString()}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Instalment Schedule Card */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm text-white uppercase tracking-wide">
              {t("Approved Instalment Terms", "Ratiba ya Malipo kwa Awamu")}
            </h3>
          </div>
          <span className="text-[11px] font-mono text-emerald-300">Payment Schedule</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {academicTerms.map((term, index) => (
            <div key={term.id} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700 space-y-1">
              <span className={`font-bold uppercase text-[10px] ${
                ['text-emerald-400', 'text-blue-400', 'text-amber-400'][index % 3]
              }`}>{term.name}</span>
              <p className="text-xl font-black font-mono">
                {term.feeSharePercent}% (TZS {getAmountDueThisTerm(term.id, term.feeSharePercent).toLocaleString()})
              </p>
              <p className="text-[11px] text-slate-400">
                {term.feeDueDate ? `Fee due: ${term.feeDueDate}` : 'Set a fee due date in School & Academic Settings'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Fee Item Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 text-xs text-slate-800">
            <h3 className="font-bold text-sm text-slate-900 border-b border-slate-200 pb-2">
              {editingItemId ? t('Edit Fee Item', 'Hariri Kipengele cha Ada') : t('Add New Fee Item', 'Ongeza Kipengele cha Ada')}
            </h3>

            <form onSubmit={handleAddItem} className="space-y-3">
              <p className="text-slate-500">
                {t('Set an amount for each class this fee applies to. Leave other classes blank.', 'Weka kiasi kwa kila darasa linalotozwa ada hii. Acha madarasa mengine wazi.')}
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item Title (English)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ICT & Coding Laboratory"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item Title (Swahili)</label>
                <input
                  type="text"
                  placeholder="e.g. Maabara ya TEHAMA"
                  value={newItemNameSw}
                  onChange={(e) => setNewItemNameSw(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Applies to</label>
                <select
                  value={appliesTo}
                  onChange={event => setAppliesTo(event.target.value as FeeStructureItem['appliesTo'])}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                >
                  <option value="All">All students</option>
                  <option value="Boarders Only">Boarders only</option>
                  <option value="Day Scholars Only">Day scholars only</option>
                  <option value="Form 4 & 6 Candidates">Form 4 &amp; 6 candidates</option>
                </select>
              </div>

              <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                {formClassLevels.length === 0 ? (
                  <p className="text-amber-800">{t('Configure school classes before adding fee amounts.', 'Weka madarasa ya shule kabla ya kuongeza ada.')}</p>
                ) : formClassLevels.map(classLevel => (
                  <label key={classLevel} className="flex items-center justify-between gap-3 font-semibold text-slate-700">
                    <span>{classLevel}</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Amount (TZS)"
                      value={newClassAmounts[classLevel] || ''}
                      onChange={event => setNewClassAmounts(current => ({
                        ...current,
                        [classLevel]: event.target.value
                      }))}
                      className="w-40 rounded-lg border border-slate-300 bg-slate-50 p-2 font-mono text-slate-900"
                    />
                  </label>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Frequency</label>
                <select
                  value={newItemFrequency}
                  onChange={(e) => setNewItemFrequency(e.target.value as any)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                >
                  <option value="Annual">Annual (Kila Mwaka)</option>
                  <option value="Per Term">Per Term (Kila Muhula)</option>
                  <option value="Once-off">Once-off (Mara Moja)</option>
                </select>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  type="checkbox"
                  id="mandatoryCheck"
                  checked={isMandatory}
                  onChange={(e) => setIsMandatory(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <label htmlFor="mandatoryCheck" className="font-semibold text-slate-700">
                  Mandatory for the selected students and classes
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                disabled={isSaving}
                className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg shadow-sm disabled:opacity-50"
                >
                {isSaving ? 'Saving…' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
