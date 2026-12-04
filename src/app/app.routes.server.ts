
import {
  RenderMode,
  ServerRoute,
} from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [

  // Prerender homepage
  {
    path: '',
    renderMode: RenderMode.Prerender,
  },

  // Render dynamic and customer-specific
  // pages in the browser
  {
    path: '**',
    renderMode: RenderMode.Client,
  },

];
