import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavBar } from './shared/nav-bar/nav-bar';
import { Header } from './shared/header/header';
import { DemoBanner } from './shared/demo-banner/demo-banner';
import { SubscriptionBanner } from './shared/subscription-banner/subscription-banner';
import { Toast } from 'primeng/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NavBar, Header, DemoBanner, SubscriptionBanner, Toast],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('frontend');
}
