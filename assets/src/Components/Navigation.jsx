import { post } from '../account-api';
import Container from "react-bootstrap/Container";
import Navbar from "react-bootstrap/Navbar";
import Nav from "react-bootstrap/Nav";
import { Link, NavLink } from "react-router-dom";
import { useTheme } from '../Theme';
import { LanguageSelector, useLanguage } from '../Language';

const Navigation = ()=>{
  const { mode, setMode } = useTheme();
  const { t } = useLanguage();
  return <Navbar className="bg-body-tertiary" expand="lg">
    <Container>
      <Navbar.Brand href="https://github.com/sposmen/gh_pr_tree_render"
        target="_blank" rel="noopener noreferrer">
        GH Pull Request Tree
      </Navbar.Brand>
      <Navbar.Toggle aria-controls="basic-navbar-nav" label={t('Toggle navigation')} />
      <Navbar.Collapse id="basic-navbar-nav">
        <Nav className="me-auto">
          <Nav.Link as={Link} to="/">{t('Home')}</Nav.Link>
          <Nav.Link as={Link} to="/tree">{t('Tree')}</Nav.Link>
          <Nav.Link as={Link} to="/config">{t('Config')}</Nav.Link>
          <Nav.Link as={NavLink} to="/help">{t('Help')}</Nav.Link>
          <Nav.Link href="/terms">{t('Terms')}</Nav.Link>
          <Nav.Link as="button" type="button" className="text-start"
            onClick={async () => { if ((await post('logout')).ok) { location.replace('/login'); } }}>
            {t('Sign out')}
          </Nav.Link>
        </Nav>
        <div className="d-flex flex-wrap gap-2">
          <LanguageSelector />
          <select className="form-select form-select-sm w-auto" aria-label={t('Color theme')}
            value={mode} onChange={event => setMode(event.target.value)}>
            <option value="system">{t('System theme')}</option>
            <option value="light">{t('Light theme')}</option>
            <option value="dark">{t('Dark theme')}</option>
          </select>
        </div>
      </Navbar.Collapse>
    </Container>
  </Navbar>
}

export default Navigation;
