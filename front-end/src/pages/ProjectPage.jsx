import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Header from '../components/Header.jsx'
import './ProjectPage.css'

function ProjectPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const [project, setProject] = useState(undefined)
  const [error, setError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const navigate = useNavigate()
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

  async function deleteProject() {
    setDeleting(true)
    setDeleteError('')
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Could not delete this project.')
      }
      navigate('/projects', { replace: true })
    } catch (err) {
      setDeleteError(err.message)
      setDeleting(false)
      setConfirmingDelete(false)
    }
  }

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

            {project.isOwner ? (
              <section className="project-page-actions" aria-label="Owner actions">
                <p className="project-page-owner-note">You own this project. Only you can see these buttons.</p>
                <Link className="project-page-button" to={`/projects/${project.id}/feedback`}>View Feedback</Link>
                <Link className="project-page-button project-page-button-light" to={`/projects/${project.id}/qr`}>Show QR Code</Link>
                {confirmingDelete ? (
                  <div className="project-page-confirm" role="group" aria-label="Confirm delete">
                    <p>Delete {project.name}? This can't be undone.</p>
                    <button type="button" className="project-page-delete" onClick={deleteProject} disabled={deleting}>
                      {deleting ? 'Deleting…' : 'Yes, delete it'}
                    </button>
                    <button type="button" className="project-page-cancel" onClick={() => setConfirmingDelete(false)} disabled={deleting}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" className="project-page-delete" onClick={() => setConfirmingDelete(true)}>
                    Delete Project
                  </button>
                )}
                {deleteError && <p className="project-page-error" role="alert">{deleteError}</p>}
              </section>
            ) : (
              <section className="project-page-actions">
                <Link className="project-page-button" to={`/feedback?game=${encodeURIComponent(project.id)}`}>
                  Leave Feedback
                </Link>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  )
}

export default ProjectPage
