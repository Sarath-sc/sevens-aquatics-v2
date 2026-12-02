
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, timeout } from 'rxjs';

import { PincodeResult } from '../../shared/models/checkout';

// Postal PIN Code API response models
interface PostOffice {
  Name: string;
  District: string;
  State: string;
  Pincode: string;
}

interface PostalApiResponse {
  Message: string;
  Status: string;
  PostOffice: PostOffice[] | null;
}

const PINCODE_API_URL =
  'https://api.postalpincode.in/pincode';

@Injectable({
  providedIn: 'root',
})
export class PincodeService {

  private readonly http = inject(HttpClient);

  // Fetch address information using PIN code
  lookupPincode(pincode: string): Observable<PincodeResult | null> {

    const normalizedPincode = pincode.trim();

    // Validate Indian PIN code format
    if (!/^[1-9]\d{5}$/.test(normalizedPincode)) {
      throw new Error('Invalid PIN code format.');
    }

    return this.http
      .get<PostalApiResponse[]>(
        `${PINCODE_API_URL}/${normalizedPincode}`
      )
      .pipe(

        // Prevent indefinite loading
        timeout(10000),

        map(response => {

          const result = response?.[0];

          if (
            !result ||
            result.Status !== 'Success' ||
            !result.PostOffice?.length
          ) {
            return null;
          }

          const firstOffice = result.PostOffice[0];

          // Remove duplicate post office names
          const postOffices = [
            ...new Set(
              result.PostOffice.map(office => office.Name)
            ),
          ].sort();

          return {
            pincode: normalizedPincode,
            state: firstOffice.State,
            district: firstOffice.District,
            postOffices,
          };
        })
      );
  }
}
