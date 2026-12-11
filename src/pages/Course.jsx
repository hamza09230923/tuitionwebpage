import Package from './Package'

// Keep the course pricing page separate from /package while reusing the same
// pricing template and checkout behaviour.
function Course() {
  return <Package coursePage />
}

export default Course
