import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { matchesSearch } from './search-text';

describe('text search', () => {
   it('ignores accents and case, in the name and in the search', () => {
      assert.ok(matchesSearch('Hệ thống kho', 'he thong'));
      assert.ok(matchesSearch('Đối soát', 'doi'));
      assert.ok(matchesSearch('CRM nội bộ', 'Nội'));
   });

   it('finds the words in any order and needs all of them', () => {
      assert.ok(matchesSearch('Landing page sự kiện', 'kien landing'));
      assert.ok(!matchesSearch('Landing page sự kiện', 'landing kho'));
   });
});
