import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header.jsx'
import './Explore.css'

function Explore() {
    const [projects, setProjects] = useState([])
    const [search, setSearch] = useState('')
    const [sort, setSort] = useState('newest')
    const [sortOpen, setSortOpen] = useState(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        setLoading(true)
        setError('')

        const params = new URLSearchParams({
            search,
            sort,
        })

        fetch(`/api/projects/public?${params.toString()}`)
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error('Could not load public projects.')
                }

                return response.json()
            })
            .then((data) => {
                setProjects(data)
                setLoading(false)
            })
            .catch((err) => {
                setError(err.message)
                setLoading(false)
            })
    }, [search, sort])

    return (
        <div className="explore-page">
            <Header />
            <main className="explore-main">

                <div className="explore-heading">
                    <h1>Explore</h1>
                    <p>Explore public projects by other developers.</p>
                </div>

                <div className="explore-controls">
                    <input
                        type="search"
                        className="explore-search"
                        placeholder="Search for a project"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="explore-sort-wrap">
                        <button
                            type="button"
                            className="explore-sort"
                            aria-label="Sort projects"
                            aria-expanded={sortOpen}
                            onClick={() => setSortOpen(!sortOpen)}
                        >
                            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                                <path d="M5 10h22M9 16h14M13 22h6" />
                            </svg>
                        </button>
                        {sortOpen && (
                            <ul className="explore-sort-menu">
                                {[
                                    { value: 'alphabetical', label: 'Alphabetical' },
                                    { value: 'newest', label: 'Newest' },
                                    { value: 'oldest', label: 'Oldest' },
                                ].map((option) => (
                                    <li key={option.value}>
                                        <button
                                            type="button"
                                            aria-pressed={sort === option.value}
                                            onClick={() => {
                                                setSort(option.value)
                                                setSortOpen(false)
                                            }}
                                        >
                                            {option.label}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className="explore-results">
                    {loading && <p className="explore-message">Loading projects...</p>}

                    {error && <p className="explore-error">{error}</p>}

                    {!loading && !error && projects.length === 0 && (
                        <div className="explore-empty">
                            <h2>No projects found.</h2>
                        </div>
                    )}

                    {!loading && !error && (
                        <p className="explore-count">
                            {projects.length}{''}
                            {projects.length === 1 ? 'project' : ' projects'} found
                        </p>
                    )}

                    {!loading && !error && projects.length > 0 && (
                        <ul className="explore-project-list">
                            {projects.map((project) => (
                                <li key={project.id} className="explore-project-card">
                                    <div className="explore-project-image">
                                        {project.image ? (
                                            <img src={project.image} alt={`${project.name} icon`} />
                                        ) : (
                                            <div className="explore-project-image-placeholder">
                                                👾
                                            </div>
                                        )}
                                    </div>
                                    <div className="explore-project-info">
                                        <h2>
                                            <Link className="explore-project-name" to={`/projects/${encodeURIComponent(project.id)}`} state={{ from: '/explore' }}>
                                                {project.name}
                                            </Link>
                                        </h2>
                                        <p className="explore-developer">by {project.developer}</p>
                                        <p className="explore-submitted">submitted {project.submitted}</p>
                                        <div className="explore-links">
                                            <Link
                                                className="explore-view-project"
                                                to={`/projects/${encodeURIComponent(project.id)}`}
                                                state={{ from: '/explore' }}
                                            >
                                                View Project
                                            </Link>

                                            <Link
                                                className="explore-view-project"
                                                to={`/feedback?game=${encodeURIComponent(project.id)}`}
                                            >
                                                Leave Feedback
                                            </Link>

                                            {project.gameUrl && (
                                                <a
                                                    className="explore-view-project"
                                                    href={project.gameUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    Play Game
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </main>

        </div>
    )
}

export default Explore