import React, { useCallback, useMemo, useRef, useState } from 'react'
import {
  BrowserRouter as Router,
  Link,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  Bot,
  BrainCircuit,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  HelpCircle,
  LibraryBig,
  LogIn,
  MessageSquareText,
  Mic2,
  Send,
  Sparkles,
  Target,
  Trash2,
  Waves,
  WandSparkles,
} from 'lucide-react'

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

type Feature = {
  icon: LucideIcon
  badge: string
  title: string
  desc: string
  tags: string[]
}

const FEATURES: Feature[] = [
  {
    icon: Bot,
    badge: 'Interview',
    title: 'AI mock interviews with follow-ups',
    desc: 'Practice with realistic follow-up questions around motivation, tradeoffs, edge cases, and post-interview reflection.',
    tags: ['follow-ups', 'role bank', 'adaptive'],
  },
  {
    icon: Mic2,
    badge: 'Voice',
    title: 'Voice delivery diagnostics',
    desc: 'Turn pacing, pauses, filler words, and answer structure into specific coaching actions you can repeat.',
    tags: ['pace', 'structure', 'confidence'],
  },
  {
    icon: Camera,
    badge: 'Video',
    title: 'Camera presence and composure',
    desc: 'Make eye contact, posture, facial cues, and stress signals visible so you can train the interview state itself.',
    tags: ['eye contact', 'stress cues', 'camera habits'],
  },
  {
    icon: BrainCircuit,
    badge: 'Report',
    title: 'One-page review report',
    desc: 'Compress long practice sessions into an executive summary with strengths, gaps, evidence clips, and next actions.',
    tags: ['evidence', 'summary', 'training plan'],
  },
  {
    icon: Database,
    badge: 'Bank',
    title: 'Company question banks',
    desc: 'Translate hiring standards into question banks, score dimensions, common pitfalls, and repeatable practice.',
    tags: ['role profile', 'scorecards', 'team standards'],
  },
  {
    icon: LibraryBig,
    badge: 'Coach',
    title: 'Weak-spot drills and flashcards',
    desc: 'Turn every exposed gap into small repeatable drills: flashcards, question sets, and a focused improvement path.',
    tags: ['spaced review', 'skill tree', 'iteration'],
  },
]

type MeterSpec = { label: string; value: number }

const METERS: MeterSpec[] = [
  { label: 'Clarity', value: 0.78 },
  { label: 'Structure', value: 0.66 },
  { label: 'Confidence', value: 0.73 },
]

type PracticeMode = {
  id: string
  icon: LucideIcon
  title: string
  prompt: string
  goal: string
}

const PRACTICE_MODES: PracticeMode[] = [
  {
    id: 'behavior',
    icon: MessageSquareText,
    title: 'Behavioral interview',
    prompt: 'I am preparing for a product manager interview. Ask me one behavioral question about conflict resolution, then follow up after I answer.',
    goal: 'STAR structure + evidence',
  },
  {
    id: 'project',
    icon: BrainCircuit,
    title: 'Project walkthrough',
    prompt: 'I want to practice explaining a complex project. First ask for context, then help me compress the answer into a 60-second version.',
    goal: 'clear thesis + metrics',
  },
  {
    id: 'pressure',
    icon: Target,
    title: 'Pressure follow-ups',
    prompt: 'Act as a strict interviewer. Ask me about my biggest failure, follow up for 3 rounds, and point out weak spots in my answer.',
    goal: 'tradeoffs + reflection',
  },
]

const QUICK_PROMPTS = [
  'Rewrite this answer using STAR',
  'Ask me 2 sharper follow-up questions',
  'Give me a 30-second spoken version',
  'Show where this sounds rehearsed',
]

type FaqItem = {
  q: string
  a: string
  tags: string[]
}

const FAQS: FaqItem[] = [
  {
    q: 'Can I use this without a backend?',
    a: 'Yes. Login, FAQ, and chat all have a frontend demo mode. For real AI, the app calls /api/ai/chat so the API key stays on the server.',
    tags: ['demo', 'frontend'],
  },
  {
    q: 'How does the AI connect to DeepSeek?',
    a: 'Set DEEPSEEK_API_KEY on the server. The proxy forwards chat requests to DeepSeek using its OpenAI-compatible chat completions endpoint.',
    tags: ['ai', 'deepseek', 'openai'],
  },
  {
    q: 'Why not put the API key in the frontend?',
    a: 'Anything shipped to the browser can be inspected. The safer path is browser -> your backend -> model provider, with auth, rate limits, and logging.',
    tags: ['security', 'key'],
  },
  {
    q: 'How do I add real login later?',
    a: 'The current login is a demo. Replace the form submit with /api/login, store the token, and use it when calling protected endpoints.',
    tags: ['auth'],
  },
]

type AuthState = {
  token: string | null
  email: string | null
}

type AuthContextValue = AuthState & {
  login: (email: string) => void
  logout: () => void
}

const AUTH_STORAGE_KEY = 'speculo.auth.v1'
const AuthContext = React.createContext<AuthContextValue | null>(null)

function loadAuth(): AuthState {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return { token: null, email: null }
    const parsed = JSON.parse(raw) as Partial<AuthState>
    return {
      token: typeof parsed.token === 'string' ? parsed.token : null,
      email: typeof parsed.email === 'string' ? parsed.email : null,
    }
  } catch {
    return { token: null, email: null }
  }
}

function saveAuth(state: AuthState) {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state))
}

function clearAuth() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY)
}

function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthContext.Provider>')
  return ctx
}

function CursorGlow() {
  const reduceMotion = useReducedMotion()

  const size = 420
  const x = useMotionValue(-size)
  const y = useMotionValue(-size)
  const xSpring = useSpring(x, { stiffness: 360, damping: 46, mass: 0.25 })
  const ySpring = useSpring(y, { stiffness: 360, damping: 46, mass: 0.25 })

  React.useEffect(() => {
    if (reduceMotion) return

    const onMove = (event: PointerEvent) => {
      x.set(event.clientX - size / 2)
      y.set(event.clientY - size / 2)
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [reduceMotion, size, x, y])

  return <motion.div className="cursorGlow" style={{ x: xSpring, y: ySpring }} aria-hidden="true" />
}

function BootOverlay({ onDone }: { onDone: () => void }) {
  const reduceMotion = useReducedMotion()

  React.useEffect(() => {
    const t = window.setTimeout(onDone, reduceMotion ? 120 : 1450)
    return () => window.clearTimeout(t)
  }, [onDone, reduceMotion])

  return (
    <motion.div
      className="boot"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.12 : 0.6, ease: 'easeOut' }}
    >
      <motion.div
        className="bootPanel"
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.99 }}
        transition={{ duration: reduceMotion ? 0.12 : 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="bootHeader">
          <strong>SPECULO</strong>
          <span>boot.sequence</span>
        </div>
        <div className="bootBody">
          <div className="bootLog" aria-label="Boot log">
            <div>
              <b>$</b> init ui.motion
            </div>
            <div>
              <b>$</b> load multimodal.pipeline
            </div>
            <div>
              <b>$</b> calibrate interview.agent
            </div>
            <div>
              <b>$</b> handshake ok
            </div>
          </div>
          <div className="bootBar" aria-hidden="true">
            <motion.div
              className="bootBarFill"
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: reduceMotion ? 0.12 : 1.25, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          <div className="bootHint">
            <span>Initializing…</span>
            <span>v0.1</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

function Meter({ value }: { value: number }) {
  const reduceMotion = useReducedMotion()

  return (
    <div className="meter" aria-hidden="true">
      <motion.div
        style={{ width: '100%', transformOrigin: '0% 50%' }}
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: value }}
        viewport={{ once: true, margin: '-20% 0px -20% 0px' }}
        transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  )
}

function FeatureCard({ feature, index }: { feature: Feature; index: number }) {
  const Icon = feature.icon

  return (
    <motion.article
      className="card"
      variants={{
        hidden: { opacity: 0, y: 16, filter: 'blur(6px)' },
        show: {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: index * 0.02 },
        },
      }}
    >
      <div className="cardTop">
        <div className="cardIcon" aria-hidden="true">
          <Icon />
        </div>
        <div className="badge">{feature.badge}</div>
      </div>
      <h3>{feature.title}</h3>
      <p>{feature.desc}</p>
      <div className="tags" aria-label="Tags">
        {feature.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>
    </motion.article>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      className="page"
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14, filter: 'blur(10px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, filter: 'blur(10px)' }}
      transition={{ duration: reduceMotion ? 0.12 : 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

function Header() {
  const location = useLocation()
  const { token, email, logout } = useAuth()
  const isHome = location.pathname === '/'

  return (
    <header className="nav">
      <div className="container navInner">
        <Link className="brand" to="/">
          <span className="brandMark" aria-hidden="true" />
          <span className="brandText">
            <strong>Speculo</strong>
            <span>multimodal interview OS</span>
          </span>
        </Link>

        <nav className="navLinks" aria-label="Navigation">
          <Link to="/ai">AI Playground</Link>
          <Link to="/faq">FAQ</Link>
          {isHome ? (
            <>
              <Link to="/#features">Features</Link>
              <Link to="/#workflow">Workflow</Link>
              <Link to="/#stack">Stack</Link>
            </>
          ) : null}
        </nav>

        <div className="ctaRow">
          {token ? (
            <button className="pill" type="button" onClick={logout} title={email ?? undefined}>
              <Trash2 size={16} />
              logout
            </button>
          ) : (
            <Link className="pill" to="/login">
              <LogIn size={16} />
              login
            </Link>
          )}
          <Link className="btnPrimary" to="/ai">
            <Bot size={16} />
            Open AI
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footerInner">
        <div>© 2026 Speculo. Built for practice.</div>
        <div className="footerLinks">
          <Link className="pill" to="/faq">
            <HelpCircle size={16} />
            FAQ
          </Link>
          <Link className="btnPrimary" to="/ai">
            <Sparkles size={16} />
            Open AI Playground
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </footer>
  )
}

function AppShell() {
  const location = useLocation()
  const reduceMotion = useReducedMotion()

  React.useEffect(() => {
    if (location.hash) return
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'auto' })
  }, [location.hash, location.pathname, reduceMotion])

  React.useEffect(() => {
    const { hash } = location
    if (!hash) return
    const id = hash.startsWith('#') ? hash.slice(1) : hash
    if (!id) return

    const t = window.setTimeout(() => {
      const el = document.getElementById(id)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 0)

    return () => window.clearTimeout(t)
  }, [location])

  return (
    <div className="app">
      <div className="appBg" aria-hidden="true">
        <CursorGlow />
      </div>
      <Header />
      <main className="main">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            className="routeLayer"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  )
}

function LandingPage() {
  const reduceMotion = useReducedMotion()
  const features = useMemo(() => FEATURES, [])

  const listVariants = useMemo(
    () => ({
      hidden: {},
      show: {
        transition: {
          delayChildren: reduceMotion ? 0 : 0.12,
          staggerChildren: reduceMotion ? 0 : 0.08,
        },
      },
    }),
    [reduceMotion],
  )

  return (
    <Page>
      <section className="hero">
        <div className="container heroGrid">
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="kicker">
              <span className="kickerDot" aria-hidden="true" />
              New: one-page reviews + evidence replay
            </div>
            <h1 className="heroTitle">
              Turn every interview into an <em>improvement loop</em>
            </h1>
            <p className="heroSub">
              Speculo uses voice, video, and text signals to turn interview practice into a repeatable coaching system: spot gaps, capture evidence, generate drills, and improve week by week.
            </p>
            <div className="heroActions">
              <Link className="btnPrimary" to="/#workflow">
                <Sparkles size={16} />
                See the workflow
                <ArrowRight size={16} />
              </Link>
              <Link className="ghost" to="/faq">
                <HelpCircle size={16} />
                FAQ
              </Link>
              <Link className="ghost" to="/login">
                <LogIn size={16} />
                Demo login
              </Link>
            </div>
          </motion.div>

          <motion.aside
            className="heroCard"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.75, ease: [0.22, 1, 0.36, 1], delay: reduceMotion ? 0 : 0.05 }}
          >
            <div className="heroCardTop">
              <strong>Session</strong>
              <span>frontend.interview</span>
            </div>
            <div className="heroCardBody">
              <div className="telemetry">
                <div className="telemetryHeader">
                  <span>Realtime signals</span>
                  <span>sync</span>
                </div>
                <div className="telemetryBody">
                  {METERS.map((m) => (
                    <div key={m.label}>
                      <div className="bootHint" style={{ padding: '0 2px', marginBottom: 6 }}>
                        <span>{m.label}</span>
                        <span>{Math.round(m.value * 100)}%</span>
                      </div>
                      <Meter value={m.value} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="signalRow">
                <div className="signal">
                  <strong>next</strong>
                  <span>Probe edge cases</span>
                </div>
                <div className="signal">
                  <strong>hint</strong>
                  <span>Use STAR to explain tradeoffs</span>
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      </section>

      <section className="section" id="features">
        <div className="container">
          <div className="sectionHead">
            <div>
              <h2>Practice that feels closer to the real interview</h2>
              <p>Not generic feedback. Speculo breaks performance into coachable signals and connects each session to the next drill.</p>
            </div>
            <Link className="pill" to="/#stack">
              <MessageSquareText size={16} />
              see.stack
            </Link>
          </div>

          <motion.div variants={listVariants} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-10% 0px -10% 0px' }}>
            <div className="grid3">
              {features.map((f, idx) => (
                <FeatureCard key={f.title} feature={f} index={idx} />
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <section className="section" id="workflow">
        <div className="container">
          <div className="sectionHead">
            <div>
              <h2>Open the page and start the training rhythm</h2>
              <p>The polish is the launch sequence. The product is the loop between conversation, evidence, action, and repetition.</p>
            </div>
            <Link className="pill" to="/ai">
              <Waves size={16} />
              open.pipeline
            </Link>
          </div>

          <motion.div
            className="grid3"
            variants={{
              hidden: {},
              show: { transition: { delayChildren: reduceMotion ? 0 : 0.08, staggerChildren: reduceMotion ? 0 : 0.1 } },
            }}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: '-10% 0px -10% 0px' }}
          >
            {[
              {
                icon: Bot,
                badge: 'Step 01',
                title: 'Enter a scenario',
                desc: 'Choose a role and question set. The AI asks in an interviewer rhythm and follows up based on your answer.',
                tags: ['role bank', 'follow-ups', 'realistic pace'],
              },
              {
                icon: BrainCircuit,
                badge: 'Step 02',
                title: 'Capture evidence',
                desc: 'Compress the long conversation into key moments: what was clear, vague, missing, or unsupported.',
                tags: ['clips', 'evidence trail', 'review'],
              },
              {
                icon: Target,
                badge: 'Step 03',
                title: 'Make the next rep better',
                desc: 'Generate drills, flashcards, answer templates, and target metrics for the next practice session.',
                tags: ['drills', 'flashcards', 'iteration'],
              },
            ].map((f, idx) => (
              <FeatureCard key={f.title} feature={f} index={idx} />
            ))}
          </motion.div>
        </div>
      </section>

      <section className="section" id="stack">
        <div className="container">
          <div className="sectionHead">
            <div>
              <h2>The technology is fast feedback, not decoration</h2>
              <p>The interface uses motion and dense signal design to make interview coaching feel immediate and readable.</p>
            </div>
            <Link className="pill" to="/faq">
              <HelpCircle size={16} />
              view.faq
            </Link>
          </div>

          <motion.div
            className="grid3"
            variants={{
              hidden: {},
              show: { transition: { delayChildren: reduceMotion ? 0 : 0.08, staggerChildren: reduceMotion ? 0 : 0.1 } },
            }}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: '-10% 0px -10% 0px' }}
          >
            {[
              {
                icon: Cpu,
                badge: 'Frontend',
                title: 'Motion and micro-interactions',
                desc: 'Route transitions, staged reveals, and dashboard-style hierarchy make complex feedback easier to scan.',
                tags: ['motion/react', 'stagger', 'reveal'],
              },
              {
                icon: Database,
                badge: 'Data',
                title: 'Structured question banks',
                desc: 'Question sets, score dimensions, and training actions stay structured so the UI can render them cleanly.',
                tags: ['schema', 'signals', 'actions'],
              },
              {
                icon: LibraryBig,
                badge: 'Learning',
                title: 'Weak-spot training loop',
                desc: 'Flashcards, drills, reminders, and progress history turn knowing the problem into actually fixing it.',
                tags: ['flashcards', 'drills', 'history'],
              },
            ].map((f, idx) => (
              <FeatureCard key={f.title} feature={f} index={idx} />
            ))}
          </motion.div>
        </div>
      </section>
    </Page>
  )
}

function FaqPage() {
  const reduceMotion = useReducedMotion()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(FAQS[0]?.q ?? null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return FAQS
    return FAQS.filter((item) => {
      const hay = `${item.q}\n${item.a}\n${item.tags.join(' ')}`.toLowerCase()
      return hay.includes(q)
    })
  }, [query])

  return (
    <Page>
      <section className="section">
        <div className="container">
          <div className="pageHead">
            <div>
              <h1 className="pageTitle">FAQ</h1>
              <p className="pageDesc">The app works as a frontend demo, and AI requests can be routed through the server-side proxy when configured.</p>
            </div>
            <Link className="btnPrimary" to="/ai">
              <Sparkles size={16} />
              Ask the AI
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="panel">
            <div className="panelRow">
              <div className="panelLabel">Search</div>
              <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: deepseek / login / key" />
            </div>
          </div>

          <div className="faqList">
            {filtered.map((item, idx) => {
              const isOpen = open === item.q
              return (
                <motion.div
                  key={item.q}
                  className={cx('faqItem', isOpen && 'faqOpen')}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: reduceMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1], delay: idx * 0.02 }}
                >
                  <button className="faqQ" type="button" onClick={() => setOpen(isOpen ? null : item.q)}>
                    <span>{item.q}</span>
                    <span className="faqToggle">{isOpen ? '−' : '+'}</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        className="faqA"
                        initial={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="faqAText">{item.a}</div>
                        <div className="tags" aria-label="Tags">
                          {item.tags.map((t) => (
                            <span key={t} className="tag">
                              {t}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>
    </Page>
  )
}

function LoginPage() {
  const { token, email, login, logout } = useAuth()
  const navigate = useNavigate()
  const [formEmail, setFormEmail] = useState(email ?? 'demo@speculo.ai')
  const [password, setPassword] = useState('demo')
  const [busy, setBusy] = useState(false)

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    window.setTimeout(() => {
      login(formEmail.trim() || 'demo@speculo.ai')
      setBusy(false)
      navigate('/')
    }, 380)
  }

  return (
    <Page>
      <section className="section">
        <div className="container">
          <div className="pageHead">
            <div>
              <h1 className="pageTitle">Demo login</h1>
              <p className="pageDesc">This is a local demo login. It stores a temporary token in browser storage so you can preview authenticated UI states.</p>
            </div>
            <Link className="pill" to="/faq" title="Why is this a demo?">
              <HelpCircle size={16} />
              Login notes
            </Link>
          </div>

          <div className="authGrid">
            <div className="panel authPanel">
              <div className="panelTitle">Sign in</div>
              <form onSubmit={onSubmit} className="form">
                <label className="field">
                  <span>Email</span>
                  <input className="input" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} autoComplete="email" />
                </label>
                <label className="field">
                  <span>Password</span>
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                </label>
                <button className="btnPrimary wide" disabled={busy} type="submit">
                  <LogIn size={16} />
                  {busy ? 'Signing in…' : 'Continue'}
                  <ArrowRight size={16} />
                </button>
              </form>
              <div className="hint">
                <span>Tip:</span> This is a demo account. Any email/password combination will continue.
              </div>
              {token ? (
                <button className="ghost wide" type="button" onClick={logout}>
                  <Trash2 size={16} />
                  Clear local session
                </button>
              ) : null}
            </div>

            <div className="panel authPanel">
              <div className="panelTitle">Next</div>
              <div className="authList">
                <div className="authItem">
                  <strong>1. Add real authentication</strong>
                  <span>Replace the form submit with `/api/login`, then store the returned token.</span>
                </div>
                <div className="authItem">
                  <strong>2. Keep AI behind a proxy</strong>
                  <span>The frontend calls `/api/ai/chat`; the server talks to DeepSeek or Ollama.</span>
                </div>
                <div className="authItem">
                  <strong>3. Add limits and logs</strong>
                  <span>Use the user token for auth, rate limits, request IDs, and cost tracking.</span>
                </div>
              </div>
              <Link className="btnPrimary wide" to="/ai">
                <Sparkles size={16} />
                Continue to AI Playground
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </Page>
  )
}

type ChatRole = 'user' | 'assistant' | 'system'
type ChatMessage = { id: string; role: ChatRole; content: string }

type AiProvider = 'server_proxy' | 'mock' | 'openai_compatible'

type AiSettings = {
  provider: AiProvider
  endpoint: string
  model: string
  apiKey: string
  systemPrompt: string
}

const AI_SETTINGS_KEY = 'speculo.ai.settings.v1'

function defaultAiSettings(): AiSettings {
  return {
    provider: 'server_proxy',
    endpoint: '/api/ai/chat',
    model: 'deepseek-v4-flash',
    apiKey: '',
    systemPrompt: 'You are an interview coach. Ask realistic follow-up questions, improve structure, and give concrete practice actions.',
  }
}

function loadAiSettings(): AiSettings {
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_KEY)
    if (!raw) return defaultAiSettings()
    const parsed = JSON.parse(raw) as Partial<AiSettings>
    return {
      provider:
        parsed.provider === 'openai_compatible' || parsed.provider === 'mock' || parsed.provider === 'server_proxy'
          ? parsed.provider
          : 'server_proxy',
      endpoint: typeof parsed.endpoint === 'string' ? parsed.endpoint : '/api/ai/chat',
      model: typeof parsed.model === 'string' ? parsed.model : defaultAiSettings().model,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      systemPrompt: typeof parsed.systemPrompt === 'string' ? parsed.systemPrompt : defaultAiSettings().systemPrompt,
    }
  } catch {
    return defaultAiSettings()
  }
}

function saveAiSettings(next: AiSettings) {
  window.localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(next))
}

function hashString(input: string) {
  let h = 0
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0
  }
  return h
}

async function mockGenerateAnswer(userText: string, history: ChatMessage[]) {
  const last = history.slice(-4).map((m) => `${m.role}: ${m.content}`).join('\n')
  const seed = `${userText}\n${last}`
  const ideas = [
    'I will first restate the interview problem, then turn it into a concrete practice step.',
    'I will use STAR to tighten the situation, task, action, and result.',
    'I will ask two follow-up questions to test your tradeoffs and edge cases.',
    'I will give you a 20-second answer template that sounds closer to a real interview.',
  ]
  const pick = ideas[Math.abs(hashString(seed)) % ideas.length]
  return `${pick}\n\nObservation: the answer most needs **a clear thesis** and **metric-backed evidence**. Interviewers are not only listening for process; they want to hear what judgment you made, why you made that tradeoff, and how you verified the outcome.\n\nFollow-ups:\n1. What was the most important success metric at the time?\n2. If your resources were cut in half, which step would you keep and which step would you drop?\n\nPractice action: compress the answer into “one thesis sentence + two data points + one reflection.” Paste your draft answer and I can rewrite it into a stronger interview version.`
}

async function callOpenAiCompatible(settings: AiSettings, messages: ChatMessage[]) {
  // Browser-side keys are unsafe. Keep this mode for local experiments only; use server_proxy for real use.
  const req = {
    model: settings.model,
    messages: [
      { role: 'system', content: settings.systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    temperature: 0.7,
  }

  const res = await fetch(settings.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
    },
    body: JSON.stringify(req),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Request failed: ${res.status} ${res.statusText}${text ? `\n${text}` : ''}`)
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty response content')
  return content
}

async function callServerProxy(settings: AiSettings, messages: ChatMessage[]) {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.model,
      systemPrompt: settings.systemPrompt,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Proxy request failed: ${res.status} ${res.statusText}${text ? `\n${text}` : ''}`)
  }

  const data = (await res.json()) as { content?: string }
  if (!data.content) throw new Error('Empty proxy response')
  return data.content
}

function AiPlaygroundPage() {
  const reduceMotion = useReducedMotion()
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings())
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'sys', role: 'assistant', content: 'Hi! Send me the role you are preparing for and the question you find hardest. I will coach you with follow-up questions and concrete drills.' },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeMode, setActiveMode] = useState(PRACTICE_MODES[0].id)
  const listRef = useRef<HTMLDivElement | null>(null)

  const updateSettings = (patch: Partial<AiSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      saveAiSettings(next)
      return next
    })
  }

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' })
  }, [messages, reduceMotion])

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text }
    setInput('')
    setMessages((prev) => [...prev, userMsg])
    setBusy(true)

    try {
      const history = [...messages, userMsg].filter((m) => m.role !== 'system')
      const answer =
        settings.provider === 'openai_compatible'
          ? await callOpenAiCompatible(settings, history)
          : settings.provider === 'server_proxy'
            ? await callServerProxy(settings, history)
            : await mockGenerateAnswer(text, history)

      const assistantMsg: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', content: answer }
      setMessages((prev) => [...prev, assistantMsg])
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const providerHint =
        settings.provider === 'openai_compatible'
          ? 'You are using browser direct mode. CORS, network rules, or an invalid key can break it. Prefer Server Proxy for real use.'
          : settings.provider === 'server_proxy'
            ? 'Server Proxy needs DEEPSEEK_API_KEY for DeepSeek, or OLLAMA_ENABLED=true with a running Ollama server. You can switch to Mock to keep testing the UI.'
            : 'Try again, or switch to Server Proxy once your DeepSeek or Ollama server is configured.'
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'system',
          content: `(Frontend notice) Request failed: ${msg}\n\n${providerHint}`,
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  const applyPrompt = (prompt: string) => {
    setInput(prompt)
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void send()
  }

  const onClear = () => {
    setMessages([{ id: 'sys', role: 'assistant', content: 'Conversation cleared. Start again with the role and the question you want to practice.' }])
  }

  return (
    <Page>
      <section className="section">
        <div className="container">
          <div className="pageHead">
            <div>
              <h1 className="pageTitle">AI Playground</h1>
              <p className="pageDesc">Pick a practice scenario, then let the AI coach you with realistic follow-up questions. Server Proxy keeps provider keys off the browser.</p>
            </div>
            <button className="pill" type="button" onClick={onClear}>
              <Trash2 size={16} />
              clear
            </button>
          </div>

          <div className="modeRail" aria-label="Practice modes">
            {PRACTICE_MODES.map((mode) => {
              const Icon = mode.icon
              const selected = activeMode === mode.id
              return (
                <button
                  className={cx('modeCard', selected && 'modeCardActive')}
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setActiveMode(mode.id)
                    applyPrompt(mode.prompt)
                  }}
                >
                  <span className="modeIcon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>{mode.title}</strong>
                    <small>{mode.goal}</small>
                  </span>
                  {selected ? <CheckCircle2 className="modeCheck" size={18} aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>

          <div className="aiGrid">
            <div className="panel">
              <div className="panelTitle">Settings</div>

              <label className="field">
                <span>Provider</span>
                <select className="input" value={settings.provider} onChange={(e) => updateSettings({ provider: e.target.value as AiProvider })}>
                  <option value="server_proxy">Server Proxy (DeepSeek / Ollama)</option>
                  <option value="mock">Mock (no key required)</option>
                  <option value="openai_compatible">Browser Direct (local testing only)</option>
                </select>
              </label>

              <label className="field">
                <span>Endpoint</span>
                <input
                  className="input"
                  value={settings.endpoint}
                  onChange={(e) => updateSettings({ endpoint: e.target.value })}
                  placeholder="/api/ai/chat or https://.../v1/chat/completions"
                />
              </label>

              <label className="field">
                <span>Model</span>
                <input className="input" value={settings.model} onChange={(e) => updateSettings({ model: e.target.value })} placeholder="Example: deepseek-v4-flash" />
              </label>

              <label className="field">
                <span>API Key (browser direct only)</span>
                <input className="input" value={settings.apiKey} onChange={(e) => updateSettings({ apiKey: e.target.value })} placeholder="Bearer token" />
              </label>

              <label className="field">
                <span>System Prompt</span>
                <textarea className="input textarea" value={settings.systemPrompt} onChange={(e) => updateSettings({ systemPrompt: e.target.value })} rows={5} />
              </label>

              <div className="hint">
                <span>Recommended:</span> use Server Proxy. Set `DEEPSEEK_API_KEY` on the server and keep secrets out of the browser bundle.
              </div>
              {settings.provider === 'openai_compatible' ? (
                <div className="warningNote">
                  <strong>Local testing only</strong>
                  <span>Browser direct requests can expose your key and may fail because of CORS. Use the server proxy for public deployments.</span>
                </div>
              ) : null}
            </div>

            <div className="panel aiChat">
              <div className="chatHeader">
                <div>
                  <div className="panelTitle">Chat</div>
                  <p>Current scenario: {PRACTICE_MODES.find((m) => m.id === activeMode)?.title}</p>
                </div>
                <div className="statusPill">
                  <span className={cx('statusDot', busy && 'statusDotBusy')} aria-hidden="true" />
                  {busy ? 'thinking' : 'ready'}
                </div>
              </div>
              <div className="chatList" ref={listRef}>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={cx(
                      'bubble',
                      m.role === 'user' && 'bubbleUser',
                      m.role === 'assistant' && 'bubbleBot',
                      m.role === 'system' && 'bubbleSystem',
                    )}
                  >
                    <div className="bubbleMeta">{m.role}</div>
                    <div className="bubbleText">{m.content}</div>
                  </div>
                ))}
                {busy ? (
                  <div className="bubble bubbleBot typingBubble" aria-live="polite">
                    <div className="bubbleMeta">assistant</div>
                    <div className="typingDots" aria-label="AI is responding">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="promptChips" aria-label="Quick prompts">
                {QUICK_PROMPTS.map((prompt) => (
                  <button key={prompt} className="promptChip" type="button" onClick={() => applyPrompt(prompt)}>
                    <WandSparkles size={14} />
                    {prompt}
                  </button>
                ))}
              </div>
              <form className="chatForm" onSubmit={onSubmit}>
                <textarea
                  className="input chatInput"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault()
                      void send()
                    }
                  }}
                  placeholder="Ask something like: How can I explain this project using STAR?"
                  rows={2}
                />
                <button className="btnPrimary" type="submit" disabled={busy}>
                  <Send size={16} />
                  {busy ? '...' : 'Send'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </Page>
  )
}

function NotFoundPage() {
  return (
    <Page>
      <section className="section">
        <div className="container">
          <div className="panel">
            <div className="panelTitle">404</div>
            <p style={{ margin: 0, color: 'rgba(234, 240, 255, 0.75)' }}>Page not found.</p>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link className="btnPrimary" to="/">
                <ArrowRight size={16} />
                Back home
              </Link>
              <Link className="pill" to="/faq">
                <HelpCircle size={16} />
                FAQ
              </Link>
            </div>
          </div>
        </div>
      </section>
    </Page>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<LandingPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/ai" element={<AiPlaygroundPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  const [booting, setBooting] = useState(true)
  const onBootDone = useCallback(() => setBooting(false), [])
  const [auth, setAuth] = useState<AuthState>(() => loadAuth())

  const login = useCallback((email: string) => {
    const next = { token: `demo-${Date.now()}`, email }
    setAuth(next)
    saveAuth(next)
  }, [])

  const logout = useCallback(() => {
    setAuth({ token: null, email: null })
    clearAuth()
  }, [])

  return (
    <Router>
      <AuthContext.Provider value={{ ...auth, login, logout }}>
        <AppRoutes />
        <AnimatePresence>{booting ? <BootOverlay onDone={onBootDone} /> : null}</AnimatePresence>
      </AuthContext.Provider>
    </Router>
  )
}
