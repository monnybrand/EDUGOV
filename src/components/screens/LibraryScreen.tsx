import React, { useMemo, useState } from 'react';
import { BookOpen, Search, Plus, RotateCcw, User, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { LibraryBook, LibraryLoan } from '../../types';

export const LibraryScreen: React.FC = () => {
  const {
    school, students, libraryBooks, libraryLoans,
    saveLibraryBook, deleteLibraryBook, saveLibraryLoan, currentUser, t
  } = useApp();
  const [tab, setTab] = useState<'inventory' | 'issues' | 'students'>('inventory');
  const [search, setSearch] = useState('');
  const [showBookForm, setShowBookForm] = useState(false);
  const [bookForm, setBookForm] = useState({ title: '', author: '', isbn: '', category: 'General', totalCopies: '1', shelfLocation: '' });
  const [issueBookId, setIssueBookId] = useState('');
  const [issueStudentId, setIssueStudentId] = useState('');
  const [issueDueDate, setIssueDueDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    return date.toISOString().slice(0, 10);
  });

  const now = new Date();
  const loansWithStatus = useMemo(() => libraryLoans.map(loan => {
    if (loan.status !== 'Returned' && new Date(`${loan.dueAt}T23:59:59`).getTime() < now.getTime()) {
      const days = Math.floor((now.getTime() - new Date(`${loan.dueAt}T23:59:59`).getTime()) / 86400000);
      return { ...loan, status: 'Overdue' as const, fineTzs: Math.max(loan.fineTzs, days * 500) };
    }
    return loan;
  }), [libraryLoans, tab, search]);

  const availableBooks = libraryBooks.filter(book => book.availableCopies > 0);
  const filteredBooks = libraryBooks.filter(book =>
    `${book.title} ${book.author} ${book.isbn || ''}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredStudents = students.filter(student =>
    `${student.firstName} ${student.middleName || ''} ${student.lastName} ${student.admissionNumber}`
      .toLowerCase().includes(search.toLowerCase())
  );
  const canManage = currentUser?.role === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'librarian';

  const submitBook = (event: React.FormEvent) => {
    event.preventDefault();
    const total = Math.max(1, Number(bookForm.totalCopies) || 1);
    const book: LibraryBook = {
      id: `book_${crypto.randomUUID()}`,
      title: bookForm.title.trim(),
      author: bookForm.author.trim(),
      isbn: bookForm.isbn.trim() || undefined,
      category: bookForm.category.trim() || 'General',
      totalCopies: total,
      availableCopies: total,
      shelfLocation: bookForm.shelfLocation.trim() || 'Unassigned',
      status: 'Available',
      addedAt: new Date().toISOString()
    };
    if (!book.title || !book.author) return;
    saveLibraryBook(book);
    setBookForm({ title: '', author: '', isbn: '', category: 'General', totalCopies: '1', shelfLocation: '' });
    setShowBookForm(false);
  };

  const issueBook = (event: React.FormEvent) => {
    event.preventDefault();
    const book = libraryBooks.find(item => item.id === issueBookId);
    const student = students.find(item => item.id === issueStudentId);
    if (!book || !student || book.availableCopies < 1) return;
    const loan: LibraryLoan = {
      id: `loan_${crypto.randomUUID()}`,
      bookId: book.id,
      bookTitle: book.title,
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      issuedAt: new Date().toISOString().slice(0, 10),
      dueAt: issueDueDate,
      fineTzs: 0,
      status: 'Borrowed',
      issuedBy: currentUser?.name || 'Librarian'
    };
    saveLibraryLoan(loan);
    const availableCopies = book.availableCopies - 1;
    saveLibraryBook({
      ...book,
      availableCopies,
      status: availableCopies === 0 ? 'Unavailable' : availableCopies / book.totalCopies <= 0.25 ? 'Limited' : 'Available'
    });
    setIssueBookId('');
    setIssueStudentId('');
  };

  const returnLoan = (loan: LibraryLoan) => {
    const returned: LibraryLoan = {
      ...loan,
      returnedAt: new Date().toISOString(),
      status: 'Returned'
    };
    saveLibraryLoan(returned);
    const book = libraryBooks.find(item => item.id === loan.bookId);
    if (book) {
      const availableCopies = Math.min(book.totalCopies, book.availableCopies + 1);
      saveLibraryBook({
        ...book,
        availableCopies,
        status: availableCopies === 0 ? 'Unavailable' : availableCopies / book.totalCopies <= 0.25 ? 'Limited' : 'Available'
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-1">
            <BookOpen className="w-4 h-4" /><span>{school.name} • Library</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900">{t('Library Management', 'Usimamizi wa Maktaba')}</h1>
          <p className="text-xs text-slate-500 mt-1">{t('Inventory, borrowing, returns and overdue fines.', 'Hifadhi, mikopo, marejesho na faini za kuchelewa.')}</p>
        </div>
        {tab === 'inventory' && canManage && (
          <button onClick={() => setShowBookForm(true)} className="px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2">
            <Plus className="w-4 h-4" /> {t('Add Book', 'Ongeza Kitabu')}
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {([['inventory', 'Book Inventory'], ['issues', 'Issue / Return'], ['students', 'Student Search']] as const).map(([key, label]) => (
          <button key={key} onClick={() => { setTab(key); setSearch(''); }} className={`px-4 py-2.5 text-xs font-bold border-b-2 ${tab === key ? 'border-emerald-700 text-emerald-700' : 'border-transparent text-slate-500'}`}>
            {t(label, key === 'inventory' ? 'Hifadhi ya Vitabu' : key === 'issues' ? 'Mikopo / Marejesho' : 'Tafuta Mwanafunzi')}
          </button>
        ))}
      </div>

      {tab === 'inventory' && (
        <div className="space-y-4">
          <div className="relative max-w-md"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Search title, author or ISBN', 'Tafuta jina, mwandishi au ISBN')} className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm" /></div>
          {showBookForm && (
            <form onSubmit={submitBook} className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 p-4 bg-white border border-slate-200 rounded-2xl">
              <input required value={bookForm.title} onChange={e => setBookForm(v => ({ ...v, title: e.target.value }))} placeholder="Title" className="p-2.5 border rounded-lg text-sm" />
              <input required value={bookForm.author} onChange={e => setBookForm(v => ({ ...v, author: e.target.value }))} placeholder="Author" className="p-2.5 border rounded-lg text-sm" />
              <input value={bookForm.isbn} onChange={e => setBookForm(v => ({ ...v, isbn: e.target.value }))} placeholder="ISBN" className="p-2.5 border rounded-lg text-sm" />
              <input value={bookForm.category} onChange={e => setBookForm(v => ({ ...v, category: e.target.value }))} placeholder="Category" className="p-2.5 border rounded-lg text-sm" />
              <input type="number" min="1" value={bookForm.totalCopies} onChange={e => setBookForm(v => ({ ...v, totalCopies: e.target.value }))} placeholder="Copies" className="p-2.5 border rounded-lg text-sm" />
              <input value={bookForm.shelfLocation} onChange={e => setBookForm(v => ({ ...v, shelfLocation: e.target.value }))} placeholder="Shelf" className="p-2.5 border rounded-lg text-sm" />
              <div className="sm:col-span-2 lg:col-span-6 flex justify-end gap-2"><button type="button" onClick={() => setShowBookForm(false)} className="px-3 py-2 text-xs font-bold text-slate-600">Cancel</button><button className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-bold">Save Book</button></div>
            </form>
          )}
          <div className="grid md:grid-cols-2 gap-3">
            {filteredBooks.map(book => (
              <div key={book.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex justify-between">
                <div><h3 className="font-black text-slate-900">{book.title}</h3><p className="text-xs text-slate-500">{book.author} • {book.category}</p><p className="text-xs mt-2">Shelf: <b>{book.shelfLocation}</b> • Available: <b>{book.availableCopies}/{book.totalCopies}</b></p></div>
                {canManage && <button onClick={() => deleteLibraryBook(book.id)} className="text-slate-400 hover:text-red-600 h-fit"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
            {!filteredBooks.length && <p className="text-sm text-slate-500 col-span-2 py-8 text-center">No books found.</p>}
          </div>
        </div>
      )}

      {tab === 'issues' && (
        <div className="space-y-5">
          {canManage && <form onSubmit={issueBook} className="grid md:grid-cols-4 gap-3 p-4 bg-white border border-slate-200 rounded-2xl">
            <select required value={issueBookId} onChange={e => setIssueBookId(e.target.value)} className="p-2.5 border rounded-lg text-sm"><option value="">Select available book</option>{availableBooks.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}</select>
            <select required value={issueStudentId} onChange={e => setIssueStudentId(e.target.value)} className="p-2.5 border rounded-lg text-sm"><option value="">Select student</option>{students.map(student => <option key={student.id} value={student.id}>{student.firstName} {student.lastName} • {student.admissionNumber}</option>)}</select>
            <input type="date" required value={issueDueDate} onChange={e => setIssueDueDate(e.target.value)} className="p-2.5 border rounded-lg text-sm" />
            <button className="bg-emerald-700 text-white rounded-lg text-xs font-bold">Issue Book</button>
          </form>}
          <div className="space-y-2">
            {loansWithStatus.map(loan => (
              <div key={loan.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div><p className="font-bold text-slate-900">{loan.bookTitle}</p><p className="text-xs text-slate-500">{loan.studentName} • {loan.admissionNumber}</p><p className="text-xs mt-1">Due: {loan.dueAt}{loan.returnedAt ? ` • Returned: ${loan.returnedAt.slice(0, 10)}` : ''}</p></div>
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${loan.status === 'Overdue' ? 'bg-red-100 text-red-700' : loan.status === 'Returned' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{loan.status}</span>
                  {loan.fineTzs > 0 && loan.status !== 'Returned' && <span className="text-xs font-bold text-red-700">TZS {loan.fineTzs.toLocaleString()} fine</span>}
                  {canManage && loan.status !== 'Returned' && <button onClick={() => returnLoan(loan)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Return</button>}
                </div>
              </div>
            ))}
            {!loansWithStatus.length && <p className="text-sm text-slate-500 py-8 text-center">No borrow records.</p>}
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="space-y-4">
          <div className="relative max-w-md"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or admission number" className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm" /></div>
          <div className="grid md:grid-cols-2 gap-3">{filteredStudents.map(student => (
            <div key={student.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center"><User className="w-4 h-4" /></div>
              <div><p className="font-bold text-sm">{student.firstName} {student.middleName} {student.lastName}</p><p className="text-xs text-slate-500">{student.admissionNumber} • {student.classLevel} {student.stream}</p></div>
            </div>
          ))}</div>
        </div>
      )}
    </div>
  );
};
