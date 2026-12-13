import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
import { getFeedbackHistory } from '../services/feedbackApi.js'
import '../ptFeedBackPage.css'
import './FeedbackHistory.css'

function FeedbackHistory() {
    const navigate = useNavigate()
    const [history, setHistory] = useState(null)
    const [error, setError] = useState(null)

    const [search, setSearch] = useState('')
    const [category, setCategory] = useState('All')
    const [sortOrder, setSortOrder] = useState('newest')
    const [sortOpen, setSortOpen] = useState(false)
    const [openGroup, setOpenGroup] = useState('')

    useEffect(() => {
        const controller = new AbortController()
        getFeedbackHistory(controller.signal).then(setHistory).catch(error => {
            if (!controller.signal.aborted) setError(error)
        })
        return () => controller.abort()
    }, [])

    const filteredHistory = useMemo(() => {
        if (!history) return []

        const query = search.trim().toLowerCase()

        return history.filter(item => {
            const matchesSearch =
                !query ||
                item.gameName?.toLowerCase().includes(query) ||
                item.developer?.toLowerCase().includes(query) ||
                item.text?.toLowerCase().includes(query)

            const matchesCategory = category === 'All' || item.category === category

            return matchesSearch && matchesCategory
        })
            .sort((a, b) => {
                const dateA = new Date(a.submittedAt || a.submitted).getTime()
                const dateB = new Date(b.submittedAt || b.submitted).getTime()

                return sortOrder === 'newest' ? dateB - dateA : dateA - dateB
            })
    }, [history, search, category, sortOrder])

    return (
        <div className="feedback-list-page">
            <Header />
            <main className="feedback-list-main">
                <Link className="feedback-list-back" onClick={() => navigate(-1)}>‹ Back</Link>

                <h1 className="feedback-list-heading h1">Feedback Log</h1>

                {error?.status === 401 ? (
                    <p className="feedback-list-empty"><Link to="/signin">Sign in</Link> to see your feedback history.</p>
                ) : error ? (
                    <p className="feedback-list-empty" role="alert">{error.message}</p>
                ) : !history ? (
                    <p className="feedback-list-empty">Loading feedback…</p>
                ) : (
                    <>
                        <section className="history-controls">
                            <div className="history-tools">
                                <input
                                    type="search"
                                    className="history-search"
                                    placeholder="Search"
                                    value={search}
                                    onChange={event => setSearch(event.target.value)}
                                    aria-label="Search feedback history"
                                />
                                <div className="history-sort-wrap">
                                    <button
                                        type="button"
                                        className="history-sort"
                                        aria-label="Sort and filter"
                                        aria-expanded={sortOpen}
                                        onClick={() => setSortOpen(!sortOpen)}
                                    >
                                        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                                            <path d="M5 10h22M9 16h14M13 22h6" />
                                        </svg>
                                    </button>
                                    {sortOpen && (
                                        <div className="history-sort-menu">
                                            <button
                                                type="button"
                                                className="history-sort-group"
                                                aria-expanded={openGroup === 'date'}
                                                onClick={() => setOpenGroup(openGroup === 'date' ? '' : 'date')}
                                            >
                                                Date
                                            </button>
                                            {openGroup === 'date' && (
                                                <div className="history-sort-sub">
                                                    <button type="button" aria-pressed={sortOrder === 'newest'} onClick={() => setSortOrder('newest')}>Newest first</button>
                                                    <button type="button" aria-pressed={sortOrder === 'oldest'} onClick={() => setSortOrder('oldest')}>Oldest first</button>
                                                </div>
                                            )}
                                            <button
                                                type="button"
                                                className="history-sort-group"
                                                aria-expanded={openGroup === 'type'}
                                                onClick={() => setOpenGroup(openGroup === 'type' ? '' : 'type')}
                                            >
                                                Type
                                            </button>
                                            {openGroup === 'type' && (
                                                <div className="history-sort-sub">
                                                    {['All', 'Bugs', 'Gameplay', 'Art', 'Audio', 'Other'].map((name) => (
                                                        <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
                                                            {name === 'All' ? 'All categories' : name}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="history-result-count" aria-live="polite">
                                {filteredHistory.length} of {history.length} submissions
                            </p>
                        </section>

                        {filteredHistory.length === 0 ? (
                            <p className="feedback-list-empty">
                                {history.length === 0
                                    ? 'No feedback found. '
                                    : 'No submissions match your search or filters. '}
                                {history.length === 0 && (
                                    <Link to="/explore">Find a project</Link>
                                )}
                            </p>
                        ) : (
                            <div className="feedback-cards">
                                {filteredHistory.map(item => (
                                    <details key={item.id} className="feedback-card">
                                        <summary className="history-card-summary">
                                            <span className="history-game-name">
                                                {item.gameName}
                                            </span>

                                            <span className="history-developer">
                                                by {item.developer}
                                            </span>

                                            <span className="history-date">
                                                submitted {item.submitted}
                                            </span>
                                        </summary>

                                        <div className="history-card-content">
                                            <p>Category: {item.category}</p>
                                            <p>{item.text}</p>
                                            <p>
                                                {item.author === 'Anonymous'
                                                    ? 'Anonymous feedback'
                                                    : 'Non-anonymous feedback'}
                                            </p>
                                        </div>

                                        {item.images?.map((url, index) => (
                                            <p key={index}>
                                                <a
                                                    href={url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    Image {index + 1}
                                                </a>
                                            </p>
                                        ))}
                                    </details>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    )
}

export default FeedbackHistory
