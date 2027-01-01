import '@/engine/older';
import '@/styles/fonts.css';
import '@/styles/base.css';
import './boot.css';
import { render } from 'preact';
import { App } from './app';

render(<App />, document.getElementById('app')!);
