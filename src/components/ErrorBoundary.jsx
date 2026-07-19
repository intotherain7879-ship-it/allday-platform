import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('ALLDAY ERP 화면 오류', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <div className="center-page">
      <div className="auth-card error-card">
        <div className="logo">A</div>
        <h1>화면을 불러오지 못했습니다</h1>
        <p>입력한 데이터는 Supabase에 보관되어 있습니다. 아래 버튼으로 화면만 다시 불러오세요.</p>
        <div className="auth-message error">{this.state.error.message || '알 수 없는 오류가 발생했습니다.'}</div>
        <button className="btn primary full-button" onClick={() => location.reload()}>ERP 다시 불러오기</button>
      </div>
    </div>
  }
}
