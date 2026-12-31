"""Small synthetic tiles, in centimetres. No raw survey files required."""
import unittest

import numpy as np

from tools.road_profiles import refit, rougher, surface


class RoadProfilesTest(unittest.TestCase):
    def setUp(self):
        z, x = np.indices((257, 257))
        self.goal = 10000.0 + 2 * x - 3 * z
        self.mesh = self.goal[::4, ::4].astype('<u2')
        self.road = np.ones_like(self.goal, dtype=bool)
        self.blocked = np.zeros_like(self.road)

    def test_sloping_tile_including_last_row_and_column(self):
        np.testing.assert_array_equal(surface(self.mesh), self.goal)
        # A raised corner only affects its own triangle in a 4 m cell.
        self.mesh[0, 0] += 12
        error = surface(self.mesh) - self.goal
        self.assertEqual(error[1, 1], 6)
        self.assertEqual(error[2, 2], 0)
        self.assertEqual(error[3, 3], 0)

    def test_remove_mesh_error_in_either_direction_and_keep_real_bump(self):
        j, i = 23, 41
        target = int(self.mesh[j, i])
        for offset in (-12, 12):
            with self.subTest(offset=offset):
                self.mesh[j, i] = target + offset
                edits, before, after = refit(self.mesh, self.goal, self.road, self.blocked)
                self.assertEqual(edits, [(j + 1) * 67 + i + 1, target + offset, target])
                self.assertEqual(max(map(abs, before)), 12)
                self.assertEqual(max(map(abs, after)), 0)
                surveyed = surface(self.mesh)
                self.assertEqual(refit(self.mesh, surveyed, self.road, self.blocked)[0], [])

    def test_preserve_seam_and_normal_samples_on_all_edges(self):
        for edge in (0, 1, -2, -1):
            self.mesh[edge, 32] += 10
            self.mesh[32, edge] += 10
        self.assertEqual(refit(self.mesh, self.goal, self.road, self.blocked)[0], [])

    def test_reject_protected_corner_and_verge_regression(self):
        self.mesh[32, 32] += 12
        self.blocked[124, 132] = True
        self.assertEqual(refit(self.mesh, self.goal, self.road, self.blocked)[0], [])
        self.blocked.fill(False)
        # The verge already agrees with the reference. Lowering the road
        # would introduce a 9 cm error one metre from the mesh vertex.
        self.road[128, 129] = False
        self.goal[128, 129] += 9
        self.assertEqual(refit(self.mesh, self.goal, self.road, self.blocked)[0], [])

    def test_reject_locally_better_fit_that_breaks_neighbouring_road_grade(self):
        self.mesh[32, 32] += 12
        # The next sample is 6 cm too high as well. Removing only the
        # central error would break the 12, 6, 0 cm trend to the east.
        self.goal[128, 132] -= 6
        self.blocked[128, 136] = True  # neighbour cannot be adjusted
        self.assertEqual(refit(self.mesh, self.goal, self.road, self.blocked)[0], [])

    def test_slope_guard_includes_triplets_ending_at_the_changed_vertex(self):
        # The flat residual would become a step at the end of each road.
        error = np.full_like(self.goal, 8)
        for dz, dx in ((0, 1), (1, 0), (1, -1), (1, 1)):
            for start in (-8, -4, 0):
                with self.subTest(direction=(dz, dx), start=start):
                    self.road.fill(False)
                    offsets = np.arange(start, start + 9, 4)
                    self.road[128 + dz * offsets, 128 + dx * offsets] = True
                    self.assertTrue(rougher(error, self.road, 128, 128, -8))
                    self.road[128 + dz * (start + 4), 128 + dx * (start + 4)] = False
                    self.assertFalse(rougher(error, self.road, 128, 128, -8))
