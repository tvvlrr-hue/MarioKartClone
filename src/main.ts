import './styles/main.css';
import { AppController } from './ui/AppController';

const root = document.getElementById('app');
if (root) {
  new AppController(root);
}
