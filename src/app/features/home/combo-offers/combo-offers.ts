
import {
  Component,
  inject,
} from '@angular/core';

import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  Observable,
  Subject,
  startWith,
  switchMap,
  defer,
  map,
  catchError,
  of,
} from 'rxjs';

import { ComboService } from '../../../core/services/combo';

import { ResolvedCombo } from '../../../shared/models/combo';
import { LoadingState } from '../../../shared/models/loading-state';

import { ComboCard } from '../../../shared/components/combo-card/combo-card';

import { ProductCardSkeleton } from '../../../shared/components/product-card-skeleton/product-card-skeleton';

@Component({
  selector: 'app-combo-offers',
  imports: [
    AsyncPipe,
    RouterLink,
    ComboCard,
    ProductCardSkeleton,
  ],
  templateUrl: './combo-offers.html',
  styleUrl: './combo-offers.scss',
})
export class ComboOffers {

  private readonly comboService =
    inject(ComboService);

  // Retry trigger
  private readonly retry$ =
    new Subject<void>();

  // Maximum homepage combo offers
  private readonly homepageComboLimit = 4;

  // Loading placeholders
  readonly skeletonItems = [1, 2, 3, 4];

  // Homepage combo offers and loading state
  readonly comboState$:
    Observable<LoadingState<ResolvedCombo[]>> =

    this.retry$.pipe(

      startWith(undefined),

      switchMap(() =>

        defer(() =>
          this.comboService.getHomepageCombos(
            this.homepageComboLimit
          )
        ).pipe(

          map((combos): LoadingState<ResolvedCombo[]> =>

            combos.length > 0

              ? {
                  status: 'success',
                  data: combos,
                }

              : {
                  status: 'empty',
                }

          ),

          catchError(() =>

            of<LoadingState<ResolvedCombo[]>>({

              status: 'error',

              message:
                'Unable to load combo offers. Please try again.',

            })

          ),

          startWith<LoadingState<ResolvedCombo[]>>({

            status: 'loading',

          })

        )

      )

    );

  // Retry failed combo requests
  retryCombos(): void {

    this.retry$.next();

  }

}
