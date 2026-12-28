import React from 'react';
import { getTanzaniaSubjects } from '../../data/tanzaniaSubjects';
import { useApp } from '../../context/AppContext';

interface SchoolSubjectsChecklistProps {
  level: string;
  selectedSubjects: string[];
  onChange: (subjects: string[]) => void;
}

export const SchoolSubjectsChecklist: React.FC<SchoolSubjectsChecklistProps> = ({
  level,
  selectedSubjects,
  onChange
}) => {
  const { t } = useApp();
  const [customSubject, setCustomSubject] = React.useState('');
  const subjects = getTanzaniaSubjects(level);

  const toggleSubject = (subject: string) => {
    onChange(selectedSubjects.includes(subject)
      ? selectedSubjects.filter(selected => selected !== subject)
      : [...selectedSubjects, subject]);
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div>
        <h3 className="font-bold text-slate-900">{t('Subjects offered by this school', 'Masomo yanayotolewa na shule hii')}</h3>
        <p className="mt-1 text-[11px] text-slate-500">
          {t('Select the Tanzania curriculum subjects your school teaches. Teacher assignments will use this list.', 'Chagua masomo ya mtaala wa Tanzania yanayofundishwa shuleni. Mgao wa walimu utatumia orodha hii.')}
          <span className="ml-1 font-semibold">{selectedSubjects.length} {t('selected', 'yamechaguliwa')}</span>
        </p>
      </div>
      {subjects.length ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map(subject => (
            <label key={subject} className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-slate-700">
              <input
                type="checkbox"
                checked={selectedSubjects.includes(subject)}
                onChange={() => toggleSubject(subject)}
                className="mt-0.5 h-4 w-4 rounded text-emerald-700"
              />
              <span>{subject}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-amber-700">{t('Choose a school education level to configure its subjects.', 'Chagua kiwango cha elimu cha shule ili kupanga masomo yake.')}</p>
      )}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={event => {
          event.preventDefault();
          const subject = customSubject.trim();
          if (!subject || selectedSubjects.some(selected => selected.toLowerCase() === subject.toLowerCase())) return;
          onChange([...selectedSubjects, subject]);
          setCustomSubject('');
        }}
      >
        <input
          value={customSubject}
          onChange={event => setCustomSubject(event.target.value)}
          placeholder={t('Add another or school-specific subject', 'Ongeza somo maalum la shule')}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 p-2 text-sm"
        />
        <button type="submit" className="rounded-lg border border-emerald-700 px-3 py-2 text-xs font-bold text-emerald-800">
          {t('Add subject', 'Ongeza somo')}
        </button>
      </form>
      {selectedSubjects.filter(subject => !subjects.includes(subject)).map(subject => (
        <button
          key={subject}
          type="button"
          onClick={() => onChange(selectedSubjects.filter(selected => selected !== subject))}
          className="mr-2 rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-900"
          aria-label={`${t('Remove', 'Ondoa')} ${subject}`}
        >
          {subject} ×
        </button>
      ))}
    </section>
  );
};
