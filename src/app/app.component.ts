import { Component, OnInit, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterOutlet } from '@angular/router';

const THEME_STORAGE_KEY = 'amma-theme';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  title = 'Amma Sales';
  /** Refleja si el tema activo es oscuro (UI del botón de tema). */
  isDarkMode = true;

  private readonly document = inject(DOCUMENT);

  ngOnInit(): void {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as 'dark' | 'light' | null;
    const isDark = saved === null ? true : saved === 'dark';
    this.applyTheme(isDark);
  }

  toggleTheme(): void {
    this.applyTheme(!this.isDarkMode);
  }

  private applyTheme(isDark: boolean): void {
    this.isDarkMode = isDark;
    const root = this.document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  }
}
