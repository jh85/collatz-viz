# Collatz Bit Visualizer

Explore how bits move from one step to the next under a generalized Collatz rule. The app runs entirely in the browser. The static files in `docs/` include the fonts, so the visualizer also works on a local network without internet access.

## The rule

Start with a positive integer $n_0$ and choose a positive multiplier $k$. Integers and finite decimals such as 2.9 and 3.1 are supported. The default multiplier is 3.

$$
T_k(n)=
\begin{cases}
n/2 & \text{if }n\text{ is even},\\
\left\lfloor (kn+1)/2 \right\rfloor & \text{if }n\text{ is odd}.
\end{cases}
$$

The floor rounds the result down after the division. With $n=3$ and $k=2.9$, the next value is $\lfloor 4.85 \rfloor=4$. For an odd integer multiplier the quotient is already an integer. If a small multiplier gives $kn<1$ at an odd step, the sequence reaches 0. Zero has a blank column and repeats with period 1.

The complete odd operation counts as one transition. The starting value occupies column 0. After 7 transitions there are 8 columns. Odd and even step counts classify each transition by its **source** integer. The last column contributes no transition.

## Read the matrix

A dot at step $j$ and bit $b$ means that $2^b$ is present in the binary expansion of $n_j$. Blank cells are zero. Bit 0 is at the bottom. The tallest value determines the number of rows. Reading a column from top to bottom gives its binary digits, with zeros above its most significant bit.

Use **Dec** or **Bin** to convert the starting value or select its base before typing. Enter a multiplier using a decimal point, or use the − and + buttons to adjust it by 0.1. The shortcuts select common odd integers. Max steps accepts a nonnegative integer. Choose **Generate** to apply the fields. The opening example, 422555, has 61 columns and 24 rows. **Reset** restores this example and the default display.

- **Examples** lets you compare 27 with multipliers 2.9, 3 and 3.1. It also includes two cycles and runs with multipliers 1 and 7.
- **Hover** to inspect a bit. Click or tap to pin the information and scroll through long values. Click the same bit or press Escape to dismiss it. Click a long statistic to open its full decimal value.
- **Scroll or pinch** to zoom. Drag in either direction to pan. Double-click a dense matrix to enlarge the area under the pointer. Use **Fit to screen** or the zoom percentage to return to the full sequence.
- **Keyboard** users can focus the matrix, move with the arrow keys, zoom with + or −, and fit with F.
- **Display** controls grid lines, axis labels, parity coloring and cycle shading. The default spacing is equal on both axes. A column spacing of 50% makes columns half as far apart as rows. Dot size is relative to the smaller cell dimension.
- **Share** copies the current run, input base, step limit, display settings, zoom and center into a URL fragment. The recipient needs access to the same host. Extremely long links may exceed the limits of other apps.
- **Export** saves a high-resolution PNG of the entire matrix, including areas outside the current zoom, or a CSV with step, decimal, binary, bit length and parity. Import the decimal and binary columns as text in spreadsheets to preserve large integers.

## Stopping and cycles

The engine checks each column, starting at step 0, in this order.

1. **Reached 1** ends the sequence immediately.
2. **Cycle Detected** means the exact integer has appeared before. A map retains the first index $i$ of each integer. If column $j$ repeats column $i$, the period is $j-i$. The cycle list includes columns $i$ through $j-1$. The matrix and CSV retain the repeat at $j$. The shading emphasizes both matching columns.
3. **Step Limit Reached** means the requested number of transitions is complete. It does not establish divergence.

| Starting value | Multiplier | Step limit | Expected result |
| ---: | ---: | ---: | --- |
| 1 | 3 | 0 | Reached 1 at step 0 |
| 27 | 2.9 | 1000 | Reached 1 after 14 steps |
| 27 | 3 | 1000 | Reached 1 after 70 steps, with a maximum of 4616 |
| 27 | 3.1 | 1000 | Reached 1 after 26 steps |
| 13 | 5 | 7 | Cycle starting at step 0, period 7 |
| 5 | 5 | 8 | Cycle starting at step 1, period 7 |
| 13 | 5 | 6 | Step limit at 26 |

Both cycle examples contain $13 \to 33 \to 83 \to 208 \to 104 \to 52 \to 26$. The next column is 13 again. With $k=3$ and $n_0=27$, the first eight decimal values are 27, 41, 62, 31, 47, 71, 107 and 161.

## Large runs

The app parses a decimal multiplier as an exact fraction $p/q$ using JavaScript BigInt. For example, 2.9 becomes $29/10$. The odd step uses integer division of $pn+q$ by $2q$, so floating-point rounding cannot change the floor. All sequence values are BigInts. Step indices use safe integers from 0 to 9,007,199,254,740,991. The computation worker sends batches to the page. **Stop** terminates that worker and leaves the last complete batch available for inspection and export.

Rapid growth can exhaust browser memory. A run stops with **Memory Limit Reached** after an estimated 32 MiB of retained sequence data, counting each integer's binary payload and 96 bytes of overhead per entry. This is a guard on sequence storage. Actual memory use varies with the browser, rendering buffers, worker copies and exports. CSV files for very large runs can be hundreds of megabytes.

Rendering uses Canvas and, where available, a separate OffscreenCanvas worker. Zoomed views draw just the visible region. When multiple bits project onto one pixel the overview combines them, and a later dot may cover an earlier color. Zoom in for individual bits. The exact data remains available in the inspector and CSV.

## Run locally

Use Node.js 22 or later. There is no build step or runtime package installation.

```sh
npm start
```

Open [localhost on port 4173](http://localhost:4173/). The included static server binds to all IPv4 interfaces and serves only the app assets. Another machine on the same network can open `http://<host-LAN-IP>:4173/` if local network rules allow it. To change the port and restrict the server to this machine, run `HOST=127.0.0.1 PORT=8080 npm start`. Serve the files over HTTP so browsers can load the JavaScript modules and workers.

## Tests

```sh
npm ci
npm test
npm run test:ui
```

The unit tests use Node's test runner. The UI tests start a separate loopback server on port 4197 and use Playwright. They use Google Chrome on Linux if installed at `/usr/bin/google-chrome`. On other systems, install Chromium once with `npx playwright install chromium` before starting the browser tests.

The tests check arithmetic, termination priority, repeat columns, actual Canvas pixels, hover data, navigation, display settings, URL restoration, PNG and CSV output, interruption, multi-thousand-bit inputs and phone layout.

## GitHub Pages

All site files live in [docs](docs/). The server code, tests and development dependencies stay outside the published directory.

In the [repository Pages settings](https://github.com/jh85/collatz-viz/settings/pages), select **Deploy from a branch**, choose `main` and `/docs`, then click **Save**. GitHub Pages publishes the site after pushes to `main`. The empty `.nojekyll` file lets Pages serve the assets directly. See GitHub's [publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) for details.

Run the tests before pushing. After deployment, open the site URL shown in Pages settings, check the 13 and 5 cycle examples and reload a shared link.
