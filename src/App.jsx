import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Atom, Award, BarChart3,
  BookOpen, Brain, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Clock3, Code2, Compass, Flame, FlaskConical, GraduationCap,
  Headphones, Home, Lightbulb, LockKeyhole, Menu, MessageCircle, MoreHorizontal,
  PanelLeftClose, Play, Plus, Search, Send, Settings2, ShieldCheck, Sparkles,
  Target, Trophy, X, Zap, Leaf, Calculator, BookMarked, RotateCcw, Moon, Sun, Info,
} from 'lucide-react';
import { subjects, allQuestions } from './data/curriculum.js';
import RezeChat from './components/RezeChat.jsx';
import { ProgrammingLanguagesPage, LanguageWorkspacePage } from './components/ProgrammingLanguages.jsx';

const STORAGE_KEY = 'mindbridge-progress-v1';

const defaultProgress = { solvedIds: [], revealedIds: [], attempts: 0, wrongAttempts: 0, hintsUsed: 0, xp: 0, recent: [], streak: 0 };

const subjectIcons = {
  code: Code2,
  calculator: Calculator,
  atom: Atom,
  flask: FlaskConical,
  leaf: Leaf,
  'book-open': BookOpen,
};

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return saved ? { ...defaultProgress, ...saved } : defaultProgress;
  } catch { return defaultProgress; }
}

function Mascot({ mood = 'idle', className = '' }) {
  const file = mood === 'celebrate' ? 'celebrate' : mood === 'greeting' ? 'greeting' : mood === 'thinking' ? 'thinking' : mood === 'encourage' ? 'encourage' : mood === 'focused' ? 'focused' : 'idle';
  return <img className={`mascot ${className}`} src={`/mascot/reze-${file}-hd.png`} alt="Mindbridge's anime learning companion" />;
}

function Brand() {
  return <div className="brand-lockup"><div className="brand-mark"><Brain size={19} strokeWidth={2.2} /></div><div><div className="brand-name">mindbridge<span>.</span></div><div className="brand-tagline">TEACH, DON'T TELL</div></div></div>;
}

function ProgressBar({ value = 0, color = 'red', height = 7 }) {
  return <div className="progress-track" style={{ height }}><div className={`progress-fill ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

function Sidebar({ page, setPage, progress, mobileOpen, closeMobile, onPractice, demoMode }) {
  const nav = [
    { id: 'home', label: 'Home', icon: Home, action: () => setPage('home') },
    { id: 'practice', label: 'Practice', icon: Play, action: onPractice },
    { id: 'programming-languages', label: 'Programming Languages', icon: Code2, action: () => setPage('programming-languages') },
    { id: 'progress', label: 'My Progress', icon: BarChart3, action: () => setPage('progress') },
    { id: 'subjects', label: 'Subjects', icon: BookOpen, action: () => setPage('subjects') },
    { id: 'settings', label: 'Settings', icon: Settings2, action: () => setPage('settings') },
    { id: 'about', label: 'About', icon: Info, action: () => setPage('about') },
  ];
  return <>
    {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={closeMobile} />}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="sidebar-top"><Brand /><button className="icon-button sidebar-close" onClick={closeMobile} aria-label="Close menu"><X size={18} /></button></div>
      <nav className="side-nav main-navigation">
        {nav.map(item => { const Icon = item.icon; const active = page === item.id || (page === 'language-workspace' && item.id === 'programming-languages'); return <button key={item.id} className={`nav-item ${active ? 'active' : ''}`} onClick={() => { item.action?.(); closeMobile(); }}><Icon size={19} /><span>{item.label}</span>{item.id === 'progress' && <span className="nav-count">{progress.solvedIds.length}</span>}</button>; })}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-powered"><div className="powered-label">Powered by</div><div className="gemini-mark"><Sparkles size={18} /> <b>Gemini</b></div><div className="sidebar-credit">Made with <span>♥</span> by <b>Aditya</b></div></div>
    </aside>
  </>;
}

function Header({ title, onMenu, progress, theme, setTheme, demoMode, onDemoMode, onExitDemo }) {
  return <header className="topbar">
    <button className="icon-button mobile-menu" onClick={onMenu} aria-label="Open menu"><Menu size={19} /></button>
    <div className="breadcrumb"><span>Mindbridge</span><ChevronRight size={14} /><b>{title}</b></div>
    <div className="topbar-actions">
      <button className="theme-toggle" onClick={() => setTheme(theme === 'day' ? 'night' : 'day')} aria-label={`Switch to ${theme === 'day' ? 'night' : 'day'} mode`} title={`Switch to ${theme === 'day' ? 'night' : 'day'} mode`}>
        {theme === 'day' ? <Moon size={17} /> : <Sun size={17} />}<span>{theme === 'day' ? 'Night mode' : 'Day mode'}</span>
      </button>
      <button className="demo-mode-button" onClick={demoMode ? onExitDemo : onDemoMode}><Sparkles size={14} /> {demoMode ? 'Exit demo' : 'Guest demo'}</button>
      <div className="profile-pill"><span className="profile-avatar">{demoMode ? 'G' : 'A'}</span><b>{demoMode ? 'Guest' : 'Aditya'}</b><ChevronDown size={14} /></div>
    </div>
  </header>;
}

function Dashboard({ progress, onStartTopic, setPage, openDoubt, onOpenProgramming, onDemoMode }) {
  const solved = progress.solvedIds.length;
  const total = allQuestions.length;
  const percentage = Math.round((solved / total) * 100);
  const firstTopic = subjects[0].topics[0];
  const topicCount = subjects.reduce((sum, subject) => sum + subject.topics.length, 0);
  const stats = [
    { label: 'Subjects', value: subjects.length, icon: BookOpen, tone: 'stat-navy' },
    { label: 'Topics', value: topicCount, icon: CheckCircle2, tone: 'stat-blue' },
    { label: 'Questions Solved', value: solved, icon: Trophy, tone: 'stat-paper' },
    { label: 'Progress', value: `${percentage}%`, icon: BarChart3, tone: 'stat-peach' },
  ];
  return <div className="page-content dashboard-page">
    <section className="dashboard-hero">
      <div className="hero-character-area">
        <div className="hero-speech">Let’s learn<br />something new! <span>♥</span></div>
        <img className="hero-character" src="/mascot/reze-hero.webp" alt="Reze, your Mindbridge study companion" />
      </div>
      <div className="hero-welcome">
        <div className="eyebrow-line"><span className="eyebrow-dot" /> YOUR LEARNING JOURNEY</div>
        <h1>Welcome back,<br className="mobile-break" /> <span>Aditya!</span></h1>
        <p>Let’s continue your learning journey <span className="welcome-star">✦</span></p>
        <div className="hero-quote">“Mistakes are just steps towards mastery.”</div>
      </div>
      <div className="hero-stats">
        {stats.map(({ label, value, icon: Icon, tone }) => <div className={`hero-stat ${tone}`} key={label}><Icon size={23} /><strong>{value}</strong><span>{label}</span></div>)}
      </div>
    </section>

    <section className="programming-spotlight">
      <div className="programming-spotlight-icon"><Code2 size={23} /></div>
      <div><span className="section-kicker">YOUR DEVELOPER LAB</span><h2>Build something real with Reze.</h2><p>10 language specialists for code, debugging and concepts.</p></div>
      <button className="programming-spotlight-open" onClick={onOpenProgramming}>Explore workspaces <ArrowRight size={15} /></button>
      <button className="programming-spotlight-demo" onClick={onDemoMode}><Sparkles size={15} /> Judge demo</button>
    </section>

    <section className="subject-showcase panel-glass">
      <div className="showcase-heading"><div><span className="heading-star">✦</span><div><h2>Choose a Subject</h2><p>Select a subject to start your learning journey</p></div></div><button className="text-button" onClick={() => setPage('subjects')}>Explore all subjects <ArrowRight size={15} /></button></div>
      <div className="showcase-subjects">{subjects.slice(0, 6).map((subject, index) => { const Icon = subjectIcons[subject.icon] || BookOpen; const ids = subject.topics.flatMap(topic => topic.questions.map(q => q.id)); const count = ids.filter(id => progress.solvedIds.includes(id)).length; return <button key={subject.id} className={`showcase-subject ${index === 0 ? 'featured' : ''}`} onClick={() => onStartTopic(subject, subject.topics[0])}><Icon size={27} /><b>{subject.name}</b><span>{index === 0 ? '(Code Smarter)' : subject.eyebrow.split(' · ')[0]}</span><small>{count}/{ids.length} mastered</small></button>; })}</div>
    </section>

    <section className="dashboard-cards-grid">
      <div className="dashboard-panel progress-panel">
        <div className="panel-title-row"><div><span className="panel-star">▥</span><h3>Your Progress</h3></div><button className="subtle-icon" onClick={() => setPage('progress')} aria-label="See detailed progress"><ArrowUpRight size={16} /></button></div>
        <div className="progress-panel-content"><div className="progress-donut" style={{ '--progress': `${percentage}%` }}><div><strong>{percentage}%</strong><span>Overall</span></div></div><div className="progress-metrics"><div><span className="metric-mark correct">✓</span><span>Correct Answers</span><b>{solved}</b></div><div><span className="metric-mark wrong">×</span><span>Wrong Attempts</span><b>{progress.wrongAttempts || 0}</b></div><div><span className="metric-mark hints">✦</span><span>Hints Used</span><b>{progress.hintsUsed || 0}</b></div><div><span className="metric-mark attempts">▸</span><span>Questions Attempted</span><b>{progress.attempts || 0}</b></div></div></div>
        <button className="panel-link" onClick={() => setPage('progress')}>View details <ArrowRight size={14} /></button>
      </div>

      <div className="dashboard-panel continue-panel">
        <div className="panel-title-row"><div><span className="panel-star">↗</span><h3>Continue Learning</h3></div><span className="small-overline">PICK UP WHERE YOU LEFT OFF</span></div>
        <div className="continue-feature"><div className="continue-art"><Code2 size={36} /><span>01</span></div><div className="continue-copy"><b>Binary Search</b><span>Programming · Algorithms</span><div className="continue-progress"><i style={{ width: `${Math.min(100, Math.round(subjects[0].topics[0].questions.filter(q => progress.solvedIds.includes(q.id)).length / subjects[0].topics[0].questions.length * 100))}%` }} /></div><small>{Math.round(subjects[0].topics[0].questions.filter(q => progress.solvedIds.includes(q.id)).length / subjects[0].topics[0].questions.length * 100)}% complete</small></div></div>
        <button className="panel-primary" onClick={() => onStartTopic(subjects[0], firstTopic)}>Continue <ArrowRight size={15} /></button>
      </div>

      <div className="dashboard-panel quick-actions-panel">
        <div className="panel-title-row"><div><span className="panel-star">✧</span><h3>Quick Actions</h3></div></div>
        <button className="quick-action" onClick={() => onStartTopic(subjects[0], firstTopic)}><span className="quick-action-icon"><Target size={17} /></span><span><b>Take a Quiz</b><small>Test your knowledge</small></span><ChevronRight size={17} /></button>
        <button className="quick-action" onClick={() => setPage('progress')}><span className="quick-action-icon"><BarChart3 size={17} /></span><span><b>View Progress</b><small>Track your performance</small></span><ChevronRight size={17} /></button>
        <button className="quick-action" onClick={() => setPage('subjects')}><span className="quick-action-icon"><BookOpen size={17} /></span><span><b>Explore Subjects</b><small>Discover more topics</small></span><ChevronRight size={17} /></button>
        <button className="quick-action" onClick={onOpenProgramming}><span className="quick-action-icon"><Code2 size={17} /></span><span><b>Programming Languages</b><small>Open specialist workspaces</small></span><ChevronRight size={17} /></button>
      </div>

      <div className="dashboard-panel tutor-promo-panel">
        <div className="panel-title-row"><div><span className="panel-star">♡</span><h3>AI Tutor</h3></div><span className="online-label"><i /> ONLINE</span></div>
        <p>Ask anything, anytime! Reze is here to help you think through it.</p>
        <div className="tutor-promo-bottom"><Mascot mood="greeting" /><div className="tutor-prompt">What would you like to learn today?</div></div>
        <button className="panel-primary" onClick={openDoubt}>Open Tutor <ArrowRight size={15} /></button>
      </div>
    </section>

    <div className="motivation-bar"><span className="quote-symbol">“</span><div><b>Small steps every day lead to big progress.</b><span>— Mindbridge</span></div><div className="quote-credit">Made with <span>♥</span> by Aditya</div></div>
    <button className="floating-mascot" onClick={openDoubt} aria-label="Ask Reze for help"><span className="floating-label">Need Help?</span><Mascot mood="idle" /><span className="floating-ping" /></button>
  </div>;
}

function SubjectsPage({ progress, onStartTopic }) {
  const [filter, setFilter] = useState('All subjects');
  const [search, setSearch] = useState('');
  const filters = ['All subjects', 'STEM', 'Languages'];
  const category = subject => ['computer-science', 'mathematics', 'physics', 'chemistry', 'biology'].includes(subject.id) ? 'STEM' : 'Languages';
  const filtered = subjects.filter(subject => (filter === 'All subjects' || category(subject) === filter) && `${subject.name} ${subject.eyebrow} ${subject.description}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="page-content subjects-page"><div className="page-intro"><div><div className="eyebrow-line"><span className="eyebrow-dot" /> YOUR LEARNING LIBRARY</div><h1>Explore <span>subjects.</span></h1><p>Choose a subject, pick a topic, and take it one question at a time.</p></div><div className="intro-stat"><strong>{allQuestions.length}</strong><span>practice challenges</span></div></div>
    <div className="library-toolbar"><div className="filter-tabs">{filters.map(item => <button className={filter === item ? 'selected' : ''} key={item} onClick={() => setFilter(item)}>{item}</button>)}</div><label className="search-field"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a subject or topic" /><kbd>⌘ K</kbd></label></div>
    <div className="library-grid">{filtered.map((subject, index) => { const Icon = subjectIcons[subject.icon] || BookOpen; const ids = subject.topics.flatMap(t => t.questions.map(q => q.id)); const done = ids.filter(id => progress.solvedIds.includes(id)).length; return <article className={`library-card subject-${subject.color}`} key={subject.id}><div className="library-card-head"><div className={`subject-icon ${subject.color}`}><Icon size={21} /></div><div className="library-card-count">{subject.topics.length} PATHS</div></div><h2>{subject.name}</h2><div className="library-eyebrow">{subject.eyebrow}</div><p>{subject.description}</p><div className="library-progress"><span>{done} / {ids.length} mastered</span><span>{Math.round(done / ids.length * 100)}%</span></div><ProgressBar value={done / ids.length * 100} color={subject.color} height={5} /><div className="topic-list">{subject.topics.map(topic => <button key={topic.id} onClick={() => onStartTopic(subject, topic)}><span><b>{topic.name}</b><small>{topic.questions.length} challenges · {topic.duration}</small></span><ArrowUpRight size={16} /></button>)}</div></article>; })}</div>
    {filtered.length === 0 && <div className="no-results"><Search size={24} /><b>No matching subjects</b><span>Try a different word or filter.</span></div>}
  </div>;
}

function ProgressPage({ progress, setPage }) {
  const total = allQuestions.length;
  const solved = progress.solvedIds.length;
  const revealed = progress.revealedIds.length;
  const subjectStats = subjects.map(subject => { const ids = subject.topics.flatMap(topic => topic.questions.map(q => q.id)); const count = ids.filter(id => progress.solvedIds.includes(id)).length; return { ...subject, done: count, total: ids.length, pct: Math.round(count / ids.length * 100) }; });
  return <div className="page-content progress-page"><div className="page-intro"><div><div className="eyebrow-line"><span className="eyebrow-dot" /> YOUR GROWTH, IN FOCUS</div><h1>Progress that <span>counts.</span></h1><p>We celebrate what you understand, not just what you finish.</p></div><button className="quiet-button" onClick={() => setPage('subjects')}><Compass size={16} /> Find a new challenge</button></div>
    <div className="progress-overview"><div className="progress-overview-main"><div className="overview-copy"><div className="section-kicker">INDEPENDENTLY MASTERED</div><div className="big-number">{solved}<span> / {total}</span></div><p>Challenges solved without revealing the answer.</p><div className="overview-badges"><span><Trophy size={14} /> {progress.xp} learning points</span><span><Flame size={14} /> {progress.streak} day streak</span></div></div><div className="progress-ring" style={{ '--p': `${Math.round(solved / total * 100)}%` }}><div><strong>{Math.round(solved / total * 100)}<small>%</small></strong><span>overall</span></div></div></div><div className="overview-side"><div className="overview-mini"><span>Attempts made</span><strong>{progress.attempts}</strong><small>Every attempt is a chance to learn.</small></div><div className="overview-mini"><span>Solutions explored</span><strong>{revealed}</strong><small>Learning from a solution still matters.</small></div></div></div>
    <div className="section-heading-row progress-heading"><div><div className="section-kicker">YOUR SUBJECT BREAKDOWN</div><h2>Skills in motion</h2></div></div><div className="progress-subject-list">{subjectStats.map(subject => { const Icon = subjectIcons[subject.icon] || BookOpen; return <div className="progress-subject" key={subject.id}><div className={`progress-subject-icon ${subject.color}`}><Icon size={18} /></div><div className="progress-subject-name"><b>{subject.name}</b><span>{subject.done} of {subject.total} mastered</span></div><div className="progress-subject-bar"><ProgressBar value={subject.pct} color={subject.color} height={6} /></div><strong>{subject.pct}%</strong></div>; })}</div>
    <div className="progress-note"><div className="note-art"><Mascot mood="encourage" /></div><div><div className="section-kicker">A NOTE FROM REZE</div><h3>Progress isn't always a straight line.</h3><p>Trying, missing, and trying again is part of learning. Every thoughtful attempt makes the next one stronger.</p></div></div>
  </div>;
}

function SettingsPage({ theme, setTheme }) {
  return <div className="page-content settings-page"><div className="page-intro"><div><div className="eyebrow-line"><span className="eyebrow-dot" /> PERSONALISE YOUR SPACE</div><h1>Settings<span>.</span></h1><p>Make Mindbridge feel comfortable for your learning sessions.</p></div></div>
    <section className="settings-card"><div className="settings-card-heading"><div className="settings-heading-icon"><Sun size={20} /></div><div><h2>Appearance</h2><p>Choose the theme you want to use across Mindbridge.</p></div></div><div className="theme-choice-grid"><button className={`theme-choice day-choice ${theme === 'day' ? 'selected' : ''}`} onClick={() => setTheme('day')}><div className="theme-preview theme-preview-day"><span /><span /><span /></div><div><b>Day mode</b><small>Snowy light · soft blue · peach</small></div>{theme === 'day' && <CheckCircle2 size={19} />}</button><button className={`theme-choice night-choice ${theme === 'night' ? 'selected' : ''}`} onClick={() => setTheme('night')}><div className="theme-preview theme-preview-night"><span /><span /><span /></div><div><b>Night mode</b><small>Midnight navy · violet · crimson</small></div>{theme === 'night' && <CheckCircle2 size={19} />}</button></div></section>
    <section className="settings-card"><div className="settings-card-heading"><div className="settings-heading-icon"><Sparkles size={20} /></div><div><h2>Your study companion</h2><p>Reze guides your reasoning, offers progressive hints and never claims that a revealed solution was solved independently.</p></div></div><div className="settings-note"><Mascot mood="idle" /><span>Theme preference is saved on this device and will be remembered when you return.</span></div></section>
  </div>;
}

function AboutPage() {
  return <div className="page-content about-page"><div className="page-intro"><div><div className="eyebrow-line"><span className="eyebrow-dot" /> THE IDEA BEHIND THE PLATFORM</div><h1>About <span>Mindbridge.</span></h1><p>Teach, Don’t Tell.</p></div></div><section className="about-card"><div className="about-brand"><div className="about-mark"><Brain size={32} /></div><div><h2>Mindbridge</h2><span>AI-powered learning companion</span></div></div><p>Mindbridge helps students build understanding by attempting real challenges, making mistakes, receiving progressive hints and reviewing worked explanations when needed. The goal is not to hand over answers — it is to help learners discover how to reach them.</p><div className="about-principles"><div><Target size={19} /><b>Think first</b><span>Start with your own reasoning.</span></div><div><Lightbulb size={19} /><b>Get a hint</b><span>Use small clues to move forward.</span></div><div><GraduationCap size={19} /><b>Understand why</b><span>Learn from the process.</span></div></div><div className="about-credit">Created with <span>♥</span> by <b>Aditya</b></div></section></div>;
}

function TutorModal({ practice, onClose, onNext, onSolved, progress, open, revealAfter }) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('active');
  const [lastFeedback, setLastFeedback] = useState(null);
  const [mood, setMood] = useState('greeting');
  const endRef = useRef(null);
  const topic = practice.topic;
  const question = topic.questions[questionIndex % topic.questions.length];
  const solvedCount = practice.topic.questions.filter(q => progress.solvedIds.includes(q.id)).length;

  useEffect(() => {
    setQuestionIndex(0); setAttempts(0); setSelected(''); setDraft(''); setMessages([]); setStatus('active'); setLastFeedback(null); setMood('greeting');
  }, [practice.key]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, loading]);

  function resetForQuestion(nextIndex) {
    setQuestionIndex(nextIndex); setAttempts(0); setSelected(''); setDraft(''); setMessages([]); setStatus('active'); setLastFeedback(null); setMood('greeting');
  }

  async function submitAnswer(value) {
    const submission = (value || selected || draft).trim();
    if (!submission || loading || status !== 'active') return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt); setLoading(true); setMood('thinking'); setDraft('');
    setMessages(prev => [...prev, { role: 'student', text: submission }]);
    try {
      const response = await fetch('/api/tutor/evaluate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId: question.id, submission, attempts: nextAttempt, revealAfter, topic: topic.name, subject: practice.subject.name }),
      });
      if (!response.ok) throw new Error('Tutor service unavailable');
      const result = await response.json();
      setAttempts(result.attempts || nextAttempt);
      setLastFeedback(result);
      if (result.isCorrect) {
        setStatus('solved'); setMood('celebrate'); onSolved(question, nextAttempt);
        setMessages(prev => [...prev, { role: 'tutor', type: 'success', text: result.feedback || 'That is correct. You worked it out yourself — well done!', hint: result.hint }]);
      } else if (result.revealSolution) {
        setStatus('revealed'); setMood('encourage'); onSolved(question, nextAttempt, true);
        setMessages(prev => [...prev, { role: 'tutor', type: 'revealed', text: result.feedback || 'You gave it a real try. Let’s walk through the reasoning together.', solution: result.solution || 'The tutor reached the solution stage, but the worked explanation did not load. Please reconnect the tutor service and try again.' }]);
      } else {
        setMood('encourage');
        setMessages(prev => [...prev, { role: 'tutor', type: 'hint', text: result.feedback || 'Not quite yet. Let’s approach it from another angle.', hint: result.hint || question.hints[Math.min(nextAttempt - 1, 2)] }]);
      }
    } catch {
      setMood('encourage');
      setMessages(prev => [...prev, { role: 'tutor', type: 'hint', text: 'I cannot reach the cloud tutor service right now. Please check your internet connection and try again. Here is a safe study nudge while you reconnect.', hint: nextAttempt < revealAfter ? question.hints[Math.min(nextAttempt - 1, 2)] : 'Your answer key stays on the cloud server. Reconnect the cloud tutor service to check this attempt and unlock the worked explanation.' }]);
    } finally { setLoading(false); setSelected(''); }
  }

  function askFollowup() {
    const text = draft.trim();
    if (!text || loading || status !== 'active') return;
    submitAnswer(text);
  }

  function advance() {
    const nextIndex = (questionIndex + 1) % topic.questions.length;
    resetForQuestion(nextIndex);
  }

  if (!open) return null;
  return <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="tutor-modal" role="dialog" aria-modal="true" aria-label="Mindbridge AI tutor">
      <div className="tutor-topbar"><div className="tutor-brand"><div className="tutor-brand-icon"><Brain size={17} /></div><div><b>Mindbridge tutor</b><span><span className="online-dot" /> Reze is here to help you think</span></div></div><div className="tutor-top-meta"><span className="attempt-pill"><Target size={14} /> Attempt {Math.min(attempts, revealAfter)} of {revealAfter}</span><button className="icon-button" onClick={onClose} aria-label="Close tutor"><X size={19} /></button></div></div>
      <div className="tutor-body">
        <div className="question-column"><div className="question-topline"><button className="back-link" onClick={onClose}><ChevronLeft size={16} /> Back to learning</button><span className="question-count">CHALLENGE {String(questionIndex + 1).padStart(2, '0')} <span>/ {String(topic.questions.length).padStart(2, '0')}</span></span></div><div className="question-breadcrumb">{practice.subject.name} <ChevronRight size={13} /> {topic.name}</div><div className="question-label"><span className="question-dot" /> YOUR CHALLENGE</div><h2>{question.prompt}</h2><div className="concept-chip"><BookOpen size={13} /> {question.concept}</div>
          <div className="answer-options">{question.options.map((option, index) => { const letter = String.fromCharCode(65 + index); return <button key={option} disabled={status !== 'active' || loading} onClick={() => setSelected(letter)} className={`answer-option ${selected === letter ? 'chosen' : ''}`}><span className="option-letter">{letter}</span><span>{option}</span>{selected === letter && <CheckCircle2 size={17} className="option-selected-icon" />}</button>; })}</div>
          {status === 'active' && <div className="question-submit-row"><div className="quiet-hint"><Lightbulb size={14} /> It's okay to make a mistake.</div><button className="primary-button submit-answer" disabled={!selected || loading} onClick={() => submitAnswer(selected)}>{loading ? 'Checking…' : 'Check my thinking'} <ArrowRight size={15} /></button></div>}
          {status !== 'active' && <div className={`result-banner ${status}`}><div className="result-banner-icon">{status === 'solved' ? <CheckCircle2 size={18} /> : <Lightbulb size={18} />}</div><div><b>{status === 'solved' ? 'You solved it independently!' : 'Solution explored'}</b><span>{status === 'solved' ? 'Your understanding earned learning points.' : 'This is recorded separately from an independent solve.'}</span></div></div>}
          <div className="question-footer"><span><LockKeyhole size={13} /> The full solution stays hidden until attempt {revealAfter}.</span><span>{solvedCount} mastered in this path</span></div>
        </div>
        <div className="conversation-column"><div className="conversation-heading"><div className="conversation-avatar"><Mascot mood="idle" /></div><div><b>Reze</b><span>Your study companion</span></div><div className="conversation-status">ACTIVE</div></div>
          <div className="conversation-stream">
            <div className="date-divider"><span>YOUR LEARNING SESSION</span></div>
            <div className="chat-message tutor-message"><div className="chat-avatar"><Mascot mood="greeting" /></div><div className="message-content"><div className="message-meta"><b>Reze</b><span>Just now</span></div><div className="message-bubble">Hey! Let's figure this out together. Try your best first — I’ll give you a little nudge when you need one. No spoilers. ✨</div></div></div>
            {messages.map((message, index) => <div className={`chat-message ${message.role === 'student' ? 'student-message' : 'tutor-message'}`} key={index}>{message.role === 'tutor' && <div className="chat-avatar"><Mascot mood={message.type === 'success' ? 'celebrate' : 'encourage'} /></div>}<div className="message-content">{message.role === 'tutor' && <div className="message-meta"><b>Reze</b><span>{message.type === 'success' ? 'Great work' : message.type === 'revealed' ? 'Worked solution' : 'A small hint'}</span></div>}<div className={`message-bubble ${message.type || ''}`}>{message.text}{message.hint && <div className="hint-card"><div className="hint-card-title"><Lightbulb size={14} /> YOUR NEXT CLUE</div><p>{message.hint}</p></div>}{message.solution && <div className="solution-card"><div className="solution-card-title"><BookOpen size={14} /> LET'S WALK THROUGH IT</div><p>{message.solution}</p></div>}</div></div></div>)}
            {loading && <div className="chat-message tutor-message"><div className="chat-avatar"><Mascot mood="thinking" /></div><div className="thinking-bubble"><span /><span /><span /></div></div>}
            <div ref={endRef} />
          </div>
          {status === 'active' ? <div className="chat-composer"><div className="composer-tip"><Sparkles size={13} /> Share your reasoning or ask a question</div><div className="composer-input-row"><input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && askFollowup()} placeholder="Type your answer or ask Reze…" disabled={loading} /><button className="send-button" disabled={!draft.trim() || loading} onClick={askFollowup} aria-label="Send answer"><Send size={16} /></button></div><div className="composer-foot"><span><ShieldCheck size={12} /> Hints first. Answers later.</span><span>{attempts}/{revealAfter} attempts</span></div></div> : <div className="next-question-footer"><div><b>{status === 'solved' ? '+20 learning points earned' : 'Keep going — understanding takes practice'}</b><span>{status === 'solved' ? 'Ready for another challenge?' : 'The next question is a fresh start.'}</span></div><button className="primary-button" onClick={advance}>Next challenge <ArrowRight size={15} /></button></div>}
        </div>
      </div>
    </section>
  </div>;
}

function QuickDoubt({ open, onClose }) {
  const [subject, setSubject] = useState('Computer Science');
  useEffect(() => {
    if (open) setSubject('Computer Science');
  }, [open]);
  if (!open) return null;

  return <div className="modal-backdrop doubt-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="doubt-modal reze-modal" role="dialog" aria-modal="true" aria-label="Chat with Reze">
      <div className="doubt-header">
        <div className="doubt-header-mascot"><Mascot mood="greeting" /></div>
        <div><div className="section-kicker">YOUR AI STUDY COMPANION</div><h2>Chat with Reze</h2><p>Ask anything. Follow up naturally. Reze remembers the conversation.</p></div>
        <button className="icon-button" onClick={onClose} aria-label="Close tutor"><X size={19} /></button>
      </div>
      <label className="form-label">SUBJECT
        <select value={subject} onChange={event => setSubject(event.target.value)}>{subjects.map(item => <option key={item.id}>{item.name}</option>)}</select>
      </label>
      <RezeChat subject={subject} welcome="Hi! I’m Reze. Ask me a question, paste your code or tell me what you’re trying to understand." />
    </section>
  </div>;
}

export default function App() {
  const [page, setPage] = useState('home');
  const [progress, setProgress] = useState(readProgress);
  const [practice, setPractice] = useState(null);
  const [doubtOpen, setDoubtOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiMode, setApiMode] = useState('demo');
  const [revealAfter, setRevealAfter] = useState(3);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('mindbridge-theme-v1') || 'day'; } catch { return 'day'; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('mindbridge-theme-v1', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    fetch('/api/health').then(res => res.json()).then(data => { setApiMode(data.aiConfigured ? 'gemini' : 'demo'); setRevealAfter(Math.max(3, Math.min(5, Number(data.revealAfter) || 3))); }).catch(() => setApiMode('demo'));
    fetch('/api/progress').then(res => res.json()).then(data => { if (data.progress) setProgress({ ...defaultProgress, ...data.progress }); }).catch(() => {});
  }, []);

  function persistProgress(next) {
    setProgress(next); localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    fetch('/api/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) }).catch(() => {});
  }

  function startTopic(subject, topic) {
    setPractice({ subject, topic, key: `${subject.id}-${topic.id}-${Date.now()}` });
  }

  function recordQuestion(question, attempts, wasRevealed = false) {
    const next = { ...progress, attempts: progress.attempts + Math.max(1, Number(attempts) || 1), wrongAttempts: (progress.wrongAttempts || 0) + (wasRevealed ? Number(attempts) : Math.max(0, Number(attempts) - 1)), hintsUsed: (progress.hintsUsed || 0) + Math.max(0, Number(attempts) - 1), recent: [...progress.recent] };
    const alreadySolved = next.solvedIds.includes(question.id);
    if (wasRevealed) {
      if (!next.revealedIds.includes(question.id)) next.revealedIds = [...next.revealedIds, question.id];
    } else if (!alreadySolved) {
      next.solvedIds = [...next.solvedIds, question.id]; next.xp += 20;
    }
    next.recent.unshift({ id: question.id, title: question.prompt.length > 54 ? `${question.prompt.slice(0, 51)}…` : question.prompt, topic: practice?.topic.name || question.topicName || 'Practice', status: wasRevealed ? 'revealed' : 'solved', when: 'Just now' });
    next.recent = next.recent.slice(0, 12);
    persistProgress(next);
  }

  const headerTitle = page === 'home' ? 'Home' : page === 'subjects' ? 'Subjects' : page === 'progress' ? 'My Progress' : page === 'settings' ? 'Settings' : page === 'about' ? 'About' : 'Practice';
  return <div className={`app-shell theme-${theme}`} data-theme={theme}>
    <Sidebar page={page} setPage={setPage} progress={progress} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} onPractice={() => { setPage('practice'); startTopic(subjects[0], subjects[0].topics[0]); }} />
    <main className="main-area"><Header title={headerTitle} onMenu={() => setMobileOpen(true)} progress={progress} theme={theme} setTheme={setTheme} />
      {page === 'home' && <Dashboard progress={progress} onStartTopic={startTopic} setPage={setPage} openDoubt={() => setDoubtOpen(true)} />}
      {(page === 'subjects' || page === 'practice') && <SubjectsPage progress={progress} onStartTopic={startTopic} />}
      {page === 'progress' && <ProgressPage progress={progress} setPage={setPage} />}
      {page === 'settings' && <SettingsPage theme={theme} setTheme={setTheme} />}
      {page === 'about' && <AboutPage />}
      <footer className="app-footer"><span>© 2026 Mindbridge</span><span>Teach, Don’t Tell <span className="footer-heart">✦</span></span><span className="api-status"><span className={`api-dot ${apiMode}`} /> {apiMode === 'gemini' ? 'AI tutor connected' : 'Interactive demo mode'}</span></footer>
    </main>
    {practice && <TutorModal key={practice.key} practice={practice} onClose={() => setPractice(null)} onSolved={recordQuestion} progress={progress} revealAfter={revealAfter} open />}
    <QuickDoubt open={doubtOpen} onClose={() => setDoubtOpen(false)} />
  </div>;
}export default function App() {
  const [page, setPage] = useState('home');
  const [progress, setProgress] = useState(readProgress);
  const [practice, setPractice] = useState(null);
  const [doubtOpen, setDoubtOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiMode, setApiMode] = useState('demo');
  const [revealAfter, setRevealAfter] = useState(3);
  const [demoMode, setDemoMode] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(null);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('mindbridge-theme-v1') || 'day'; } catch { return 'day'; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('mindbridge-theme-v1', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    fetch('/api/health').then(res => res.json()).then(data => {
      setApiMode(data.aiConfigured ? 'gemini' : 'demo');
      setRevealAfter(Math.max(3, Math.min(5, Number(data.revealAfter) || 3)));
    }).catch(() => setApiMode('demo'));
    fetch('/api/progress').then(res => res.json()).then(data => {
      if (data.progress) setProgress({ ...defaultProgress, ...data.progress });
    }).catch(() => {});
  }, []);

  function persistProgress(next) {
    setProgress(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    if (!demoMode) {
      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
    }
  }

  function startTopic(subject, topic) {
    setPractice({ subject, topic, key: subject.id + '-' + topic.id + '-' + Date.now() });
  }

  function openProgrammingHub() {
    setSelectedLanguage(null);
    setPage('programming-languages');
  }

  function enterDemoMode() {
    setDemoMode(true);
    setSelectedLanguage(null);
    setPractice(null);
    setDoubtOpen(false);
    setPage('programming-languages');
  }

  function exitDemoMode() {
    setDemoMode(false);
    setSelectedLanguage(null);
    setPage('home');
  }

  function recordQuestion(question, attempts, wasRevealed = false) {
    const next = {
      ...progress,
      attempts: progress.attempts + Math.max(1, Number(attempts) || 1),
      wrongAttempts: (progress.wrongAttempts || 0) + (wasRevealed ? Number(attempts) : Math.max(0, Number(attempts) - 1)),
      hintsUsed: (progress.hintsUsed || 0) + Math.max(0, Number(attempts) - 1),
      recent: [...progress.recent],
    };
    const alreadySolved = next.solvedIds.includes(question.id);
    if (wasRevealed) {
      if (!next.revealedIds.includes(question.id)) next.revealedIds = [...next.revealedIds, question.id];
    } else if (!alreadySolved) {
      next.solvedIds = [...next.solvedIds, question.id];
      next.xp += 20;
    }
    next.recent.unshift({
      id: question.id,
      title: question.prompt.length > 54 ? question.prompt.slice(0, 51) + '…' : question.prompt,
      topic: practice?.topic.name || question.topicName || 'Practice',
      status: wasRevealed ? 'revealed' : 'solved',
      when: 'Just now',
    });
    next.recent = next.recent.slice(0, 12);
    persistProgress(next);
  }

  const titleByPage = {
    home: 'Home',
    subjects: 'Subjects',
    progress: 'My Progress',
    settings: 'Settings',
    about: 'About',
    practice: 'Practice',
    'programming-languages': 'Programming Languages',
    'language-workspace': selectedLanguage ? selectedLanguage.name + ' Studio' : 'Language Workspace',
  };
  const headerTitle = titleByPage[page] || 'Mindbridge';

  return <div className={'app-shell theme-' + theme} data-theme={theme}>
    <Sidebar
      page={page}
      setPage={setPage}
      progress={progress}
      mobileOpen={mobileOpen}
      closeMobile={() => setMobileOpen(false)}
      demoMode={demoMode}
      onPractice={() => { setPage('practice'); startTopic(subjects[0], subjects[0].topics[0]); }}
    />
    <main className="main-area">
      <Header
        title={headerTitle}
        onMenu={() => setMobileOpen(true)}
        progress={progress}
        theme={theme}
        setTheme={setTheme}
        demoMode={demoMode}
        onDemoMode={enterDemoMode}
        onExitDemo={exitDemoMode}
      />
      {page === 'home' && <Dashboard
        progress={progress}
        onStartTopic={startTopic}
        setPage={setPage}
        openDoubt={() => setDoubtOpen(true)}
        onOpenProgramming={openProgrammingHub}
        onDemoMode={enterDemoMode}
      />}
      {(page === 'subjects' || page === 'practice') && <SubjectsPage progress={progress} onStartTopic={startTopic} />}
      {page === 'programming-languages' && <ProgrammingLanguagesPage onChoose={language => { setSelectedLanguage(language); setPage('language-workspace'); }} onDemoMode={enterDemoMode} />}
      {page === 'language-workspace' && <LanguageWorkspacePage language={selectedLanguage} onBack={openProgrammingHub} />}
      {page === 'progress' && <ProgressPage progress={progress} setPage={setPage} />}
      {page === 'settings' && <SettingsPage theme={theme} setTheme={setTheme} />}
      {page === 'about' && <AboutPage />}
      <footer className="app-footer"><span>© 2026 Mindbridge</span><span>Teach, Don’t Tell <span className="footer-heart">✦</span></span><span className="api-status"><span className={'api-dot ' + apiMode} /> {apiMode === 'gemini' ? 'AI tutor connected' : 'Interactive demo mode'}</span></footer>
    </main>
    {practice && <TutorModal key={practice.key} practice={practice} onClose={() => setPractice(null)} onSolved={recordQuestion} progress={progress} revealAfter={revealAfter} open />}
    <QuickDoubt open={doubtOpen} onClose={() => setDoubtOpen(false)} />
  </div>;
}
