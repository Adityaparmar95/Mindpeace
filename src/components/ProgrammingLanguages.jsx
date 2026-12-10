import { useState } from 'react';
import { ArrowLeft, ArrowRight, Braces, Bug, Code2, Compass, Database, GraduationCap, Lightbulb, Sparkles, Terminal } from 'lucide-react';
import RezeChat from './RezeChat.jsx';
import { programmingLanguages } from '../data/programming-languages.js';

const iconFor = id => {
  if (id === 'sql') return Database;
  if (id === 'dsa') return Compass;
  if (id === 'html' || id === 'css') return Braces;
  if (id === 'python' || id === 'java' || id === 'cpp' || id === 'c') return Terminal;
  return Code2;
};

export function ProgrammingLanguagesPage({ onChoose, onDemoMode }) {
  return (
    <div className="page-content programming-hub-page">
      <section className="programming-hub-hero">
        <div>
          <div className="eyebrow-line"><span className="eyebrow-dot" /> BUILD YOUR DEVELOPER SKILL TREE</div>
          <h1>Programming <span>Languages.</span></h1>
          <p>Choose your stack. Meet a focused Reze specialist. Build, debug and understand real code.</p>
          <button className="panel-primary programming-demo-cta" onClick={onDemoMode}><Sparkles size={16} /> Launch judge demo <ArrowRight size={15} /></button>
        </div>
        <div className="programming-hub-art"><div className="programming-orbit orbit-one" /><div className="programming-orbit orbit-two" /><div className="programming-hub-logo"><Code2 size={43} /><span>REZE / DEV</span></div><div className="programming-float-chip">10 learning paths</div><div className="programming-float-chip lower">Code · Debug · Master</div></div>
      </section>

      <div className="programming-hub-heading">
        <div><span className="section-kicker">THE SPECIALIST LIBRARY</span><h2>Pick your workspace</h2></div>
        <span>{programmingLanguages.length} dedicated workspaces</span>
      </div>
      <div className="programming-language-grid">
        {programmingLanguages.map((language, index) => {
          const Icon = iconFor(language.id);
          return (
            <article className={'programming-language-card lang-' + language.accent} key={language.id}>
              <div className="programming-language-card-top">
                <div className="programming-language-symbol"><Icon size={22} /></div>
                <span className="programming-language-index">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <span className="programming-language-category">{language.category}</span>
              <h3>{language.name}</h3>
              <p>{language.description}</p>
              <div className="programming-language-specialist"><Sparkles size={13} /><span>{language.specialist}</span></div>
              <button type="button" onClick={() => onChoose(language)}>Open workspace <ArrowRight size={15} /></button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function LanguageWorkspacePage({ language, onBack }) {
  const [mode, setMode] = useState('solution');
  if (!language) {
    return <div className="page-content"><button className="quiet-button" onClick={onBack}><ArrowLeft size={15} /> Back to languages</button><p>Choose a language to open its specialist workspace.</p></div>;
  }
  const ModeIcon = mode === 'solution' ? Code2 : mode === 'socratic' ? Lightbulb : Bug;

  return (
    <div className="page-content language-workspace-page">
      <button className="language-back-button" onClick={onBack}><ArrowLeft size={15} /> All programming languages</button>
      <section className="language-workspace-hero">
        <div className={'language-workspace-emblem lang-' + language.accent}><ModeIcon size={27} /></div>
        <div className="language-workspace-intro">
          <span className="section-kicker">{language.category} · REZE SPECIALIST WORKSPACE</span>
          <h1>{language.name} <span>Studio.</span></h1>
          <p>{language.specialist} · {language.level}</p>
          <small>{language.description}</small>
        </div>
        <div className="language-workspace-live"><i /> AI SPECIALIST ONLINE</div>
      </section>

      <section className="language-workspace-layout">
        <aside className="language-workspace-sidebar">
          <div className="language-mode-card">
            <span className="section-kicker">CHOOSE YOUR LEARNING STYLE</span>
            <h3>How should Reze help?</h3>
            <div className="language-mode-toggle" role="group" aria-label="Reze response mode">
              <button type="button" className={mode === 'solution' ? 'selected' : ''} onClick={() => setMode('solution')}><Code2 size={15} /><span>Full Code Solution</span></button>
              <button type="button" className={mode === 'socratic' ? 'selected' : ''} onClick={() => setMode('socratic')}><Lightbulb size={15} /><span>Socratic Tutor Mode</span></button>
              <button type="button" className={mode === 'bug-hunt' ? 'selected bug-hunt-mode' : ''} onClick={() => setMode('bug-hunt')}><Bug size={15} /><span>Bug Hunt Challenge</span></button>
            </div>
            <p>{mode === 'solution' ? 'Get complete runnable code, implementation notes and a clear explanation.' : mode === 'socratic' ? 'Start with focused clues and guided steps. Ask for the full solution whenever you are ready.' : 'Find and fix a realistic bug. Reze reviews your attempt and explains the correction.'}</p>
          </div>

          <div className="language-topics-card">
            <span className="section-kicker">SPECIALIST COVERAGE</span>
            <h3>What we can work on</h3>
            {language.topics.map((topic, index) => <div className="language-topic-row" key={topic}><span>{String(index + 1).padStart(2, '0')}</span>{topic}</div>)}
          </div>

          <div className="language-tip-card"><GraduationCap size={19} /><div><b>Built to teach, not just answer.</b><span>Ask Reze to explain decisions, complexity and alternative approaches.</span></div></div>
        </aside>

        <section className="language-workspace-chat-panel">
          <div className="language-workspace-chat-heading">
            <div><div className="section-kicker">YOUR SPECIALIST SESSION</div><h2>Chat with Reze</h2></div>
            <span><i /> {mode === 'solution' ? 'SOLUTION MODE' : 'SOCRATIC MODE'}</span>
          </div>
          <RezeChat
            subject={language.name}
            language={language.name}
            mode={mode}
            starterPrompts={language.prompts}
            autoStartPrompt={mode === 'bug-hunt' ? 'Start a Bug Hunt Challenge for ' + language.name + '. Give me one realistic 8–15 line buggy code snippet and ask me to fix it. Do not reveal the answer yet.' : ''}
            welcome={mode === 'bug-hunt' ? 'Bug Hunt is ready. Reze will create a realistic debugging challenge and grade your fix.' : 'I’m your ' + language.specialist + '. Ask me to build something, review your code, explain a concept or debug an issue.'}
            placeholder={'Ask your ' + language.name + ' specialist…'}
          />
        </section>
      </section>
    </div>
  );
}

