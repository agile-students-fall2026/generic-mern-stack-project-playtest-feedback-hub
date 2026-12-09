import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import Header from '../components/Header.jsx'
import './MyProjects.css'

function MyProjects() {
  const [projects, setProjects] = useState(null)
  const [error, setError] = useState('')
  const [signedOut, setSignedOut] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/projects', { signal: controller.signal })
      .then((response) => {
        if (response.status === 401) {
          setSignedOut(true)
          throw new Error('Sign in to view your projects.')
        }
        if (!response.ok) throw new Error('Could not load your projects.')
        return response.json()
      })
      .then(setProjects)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message)
      })
    return () => controller.abort()
  }, [])

  async function handleDeleteProject(projectId) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this project?'
    )
    if (!confirmed) return

    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Could not delete project.')
      }

      setProjects((currentProjects) =>
        currentProjects.filter((project) => project.id !== projectId)
      )
    } catch (error) {
      setError(error.message)
    }
  }
  const term = search.trim().toLowerCase()
  const shown = projects?.filter((project) => {
    if (!term) return true
    return project.name.toLowerCase().includes(term)
      || project.developer.toLowerCase().includes(term)
  })
  return (
    <div className="projects-page">
      <Header />
      <main className="projects-main">

        <h1>My Projects</h1>
        <input
          type="search"
          className="project-search"
          placeholder="Search your games or developers"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {!projects && !error && <p>Loading projects…</p>}
        {error && <p role="alert">{error} {signedOut && <Link to="/signin">Sign in</Link>}</p>}
        {shown?.length === 0 && <p>No projects found.</p>}
        <ul className="project-list">
          {shown?.map((project) => (
            <li className="project-card" key={project.id}>
              <span className="project-icon" aria-hidden="true">
                {project.image ? (
                  <img src={project.image} alt="" />
                ) : (
                  <div className="project-icon-placeholder"></div>
                )}
              </span>
              <Link className="project-feedback-link" to={`/projects/${project.id}/feedback`}>
                <h2>{project.name}</h2>
                <p>by {project.developer}</p>
                <p>submitted {project.submitted}</p>
              </Link>
              <Link className="project-qr" to={`/projects/${project.id}/qr`}>
                <QRCodeSVG
                  value={`${window.location.origin}${project.qrPath || `/feedback?game=${project.id}`}`}
                  size={64}
                />
              </Link>
              <button
                className="delete-project-button"
                aria-label={`Delete ${project.name}`}
                title="Delete project"
                onClick={() => handleDeleteProject(project.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {projects && <Link className="add-project" to="/projects/new">Add Project</Link>}
      </main>

    </div>
  )
}

export default MyProjects
