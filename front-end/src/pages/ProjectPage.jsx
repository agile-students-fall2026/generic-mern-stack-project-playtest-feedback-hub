import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import Header from '../components/Header.jsx'
import './ProjectPage.css'

function ProjectPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const [project, setProject] = useState(undefined)
  const [error, setError] = useState('')
  const backTo = location.state?.from ?? '/explore'

  useEffect(() => {
    const controller = new AbortController()
    setProject(undefined)
    setError('')
    fetch(`/api/projects/${encodeURIComponent(projectId)}`, { signal: controller.signal })
      .then((response) => {
        if (response.status === 404) return null
        if (!response.ok) throw new Error('Could not load this project. Please try again.')
        return response.json()
      })
      .then(setProject)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [projectId])

  return (
    <div className="project-page">
      <Header />
      <main className="project-page-main">
        <Link className="project-page-back" to={backTo}>‹ Back</Link>

        {project === undefined && !error && <p className="project-page-message">Loading project…</p>}
        {error && <p className="project-page-message" role="alert">{error}</p>}
        {project === null && (
          <div className="project-page-missing">
            <h1>Project not found</h1>
            <p>It may have been deleted, or the link is wrong.</p>
            <Link to="/explore">Explore other projects</Link>
          </div>
        )}

        {project && (
          <article className="project-page-details">
            <div className="project-page-image">
              {project.image ? (
                <img src={project.image} alt={`${project.name} cover`} />
              ) : (
                <div className="project-page-image-placeholder" aria-hidden="true">👾</div>
              )}
            </div>

            <div className="project-page-title">
              <h1>{project.name}</h1>
              <span className="project-page-badge">
                {project.visibility === 'private' ? 'Link only' : 'Public'}
              </span>
            </div>
            <p className="project-page-developer">by {project.developer}</p>
            <p className="project-page-date">submitted {project.submitted}</p>

            <section className="project-page-about">
              <h2>About this game</h2>
              {project.description ? (
                <p>{project.description}</p>
              ) : (
                <p className="project-page-empty">No description yet.</p>
              )}
            </section>
          </article>
        )}
      </main>
    </div>
  )
}

export default ProjectPage
