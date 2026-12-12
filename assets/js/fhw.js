/* Fig. 5 of the paper, redrawn natively (section 04, #weights): G1 objective change, online runs.
   Vanilla JS, no libraries, no network requests (works from file://). Touches only its own block ([data-fhw]).

   index.html holds the final state (see assets/css/fhw.css). This file adds, once it runs:
   - the story, when motion is allowed, played once when the charts come into view (about 10 s):
       1  the two request rows set up: weight chips, then the tracker bars fill along time; at 3.6 s the
          dashed handover line drops and the GAC bar lights up
       2  a playhead sweeps 0 -> 9.2 s at an even pace (6.5 s); the curves of the three charts draw on behind it,
          a dot rides each two-run mean; past 3.6 s the band between the two means shades in with them
       3  at 6.0 s and 8.3 s the playhead leaves a marker (dotted line, bold time) and that moment's three
          snapshots rise in and their loops start (together; each file starts on that moment = its poster)
       4  at the end the hand-motion means count up to their values at the right
     then it rests in the final state, the snapshot loops playing on. Two buttons: pause / play (the story and the
     loops) and play again; paused while off screen; scrolled past before it ends: final state at once.
     Reduced motion: final state with the posters; play starts the loops, play again the story.
   - the snapshot loops (<video muted playsinline loop preload="none" poster>): a moment's three play together,
     only while they are on screen, once the story has reached that moment (or it rests in its final state) and
     while nothing is paused; they load when they are first played.
   - hover / tap on a chart: crosshair at time t through the three charts, a dot on each request's two-run
     mean (the plotted line), and a card with both values and the tracker in control at t.
   Only transform and opacity are animated (Web Animations, compositor); one requestAnimationFrame loop runs
   only while the story plays on screen, for the playhead's time label and the count-up.
   Sets window.__fhwReady once set up. If anything throws, everything made here is removed again and the
   final state stays. */
(function () {
  'use strict';
  var d = document, w = window;
  var root = d.querySelector('[data-fhw]');
  if (!root || root.__fhw) return;
  var DATA = {"tEnd":9.2,"tHand":3.6,"hz":50,"n":460,"metrics":{"ori":{"lo":1.0,"hi":30.0,"unit":"\u00b0","name":"Wrist orientation error (\u00b0)"},"pos":{"lo":0.2,"hi":20.0,"unit":" cm","name":"Wrist position error (cm)"},"pel":{"lo":0.5,"hi":18.0,"unit":" cm","name":"Horizontal pelvis error (cm)"}},"series":{"ori":{"global":[28.694,26.313,24.063,20.548,16.686,13.495,11.08,9.076,7.626,6.82,6.273,6.321,6.801,6.938,6.61,6.418,5.988,5.346,4.993,5.229,5.391,5.659,6.163,6.488,6.669,7.039,7.651,8.621,9.966,11.508,13.129,14.63,15.958,17.08,18.03,18.838,19.338,19.391,18.937,18.04,16.833,15.571,14.457,13.49,12.619,11.672,10.596,9.349,8.231,7.48,7.229,7.331,7.842,8.438,8.835,9.077,9.162,8.892,8.499,8.159,7.908,7.853,8.018,8.017,7.741,7.144,6.455,5.791,5.622,5.909,6.514,7.178,7.768,8.072,7.962,7.485,6.838,6.139,5.64,5.538,5.837,6.447,7.391,8.351,9.328,10.345,11.433,12.481,13.408,14.018,14.125,13.622,12.564,11.302,9.926,8.671,7.623,6.781,5.993,5.324,4.793,4.578,4.668,4.951,5.36,5.823,6.08,6.086,6.003,5.867,5.704,5.467,5.231,5.036,5.104,5.325,5.663,6.08,6.492,6.682,6.728,6.793,6.968,7.018,7.04,7.372,7.896,8.486,8.73,8.592,7.802,6.745,5.807,5.367,5.228,5.132,4.746,4.168,3.694,3.438,3.432,3.585,3.528,3.48,3.459,3.637,4.217,5.087,5.933,6.761,7.518,8.089,8.559,8.994,9.444,9.848,10.309,10.902,11.538,11.892,11.906,11.652,11.102,10.421,9.88,9.483,9.036,8.577,8.041,7.586,7.32,7.349,7.463,7.672,7.848,8.14,8.699,9.777,10.23,10.932,8.199,9.289,10.325,11.907,13.535,14.643,15.238,15.504,15.61,15.681,15.733,15.718,15.57,15.392,15.175,14.941,14.648,14.337,13.94,13.417,12.75,12.003,11.172,10.38,9.281,8.061,6.952,6.092,5.447,5.341,5.549,5.86,6.159,6.389,6.617,6.927,7.243,7.537,7.736,7.812,7.786,7.685,7.515,7.349,7.202,7.066,6.985,6.946,6.95,7.043,7.222,7.465,7.77,8.133,8.489,8.83,9.154,9.455,9.707,9.939,10.136,10.321,10.513,10.762,11.054,11.384,11.752,12.129,12.467,12.769,13.036,13.243,13.394,13.491,13.538,13.531,13.474,13.412,13.369,13.326,13.272,13.21,13.108,12.946,12.729,12.493,12.262,12.048,11.857,11.697,11.581,11.502,11.449,11.428,11.458,11.492,11.537,11.613,11.7,11.774,11.853,11.948,12.038,12.123,12.203,12.267,12.292,12.31,12.328,12.349,12.383,12.453,12.518,12.574,12.625,12.692,12.751,12.804,12.847,12.89,12.925,12.949,12.973,13.004,13.043,13.092,13.143,13.205,13.273,13.332,13.372,13.401,13.415,13.416,13.41,13.391,13.348,13.293,13.234,13.181,13.144,13.138,13.163,13.207,13.249,13.274,13.269,13.237,13.184,13.125,13.072,13.041,13.024,13.012,13.002,13.013,13.055,13.128,13.228,13.346,13.453,13.522,13.569,13.607,13.652,13.72,13.831,13.966,14.105,14.238,14.364,14.463,14.53,14.571,14.575,14.544,14.506,14.459,14.44,14.455,14.493,14.525,14.558,14.584,14.597,14.589,14.577,14.559,14.528,14.507,14.503,14.516,14.533,14.56,14.577,14.583,14.566,14.539,14.478,14.39,14.278,14.161,14.063,14.002,13.973,13.969,13.966,13.939,13.887,13.82,13.737,13.657,13.595,13.555,13.531,13.549,13.589,13.646,13.719,13.811,13.899,13.969,14.027,14.052,14.025,13.953,13.848,13.698,13.516,13.316,13.081,12.837,12.601,12.378,12.198,12.114,12.109,12.212,12.383,12.569,12.706,12.789,12.786,12.755,12.698,12.641,12.612,12.597,12.529,12.507,12.51,12.481,12.505,12.595,12.628,12.671,12.732,12.727,12.684,12.648,12.573,12.487,12.418,12.364,12.324,12.289,12.248,12.191,12.131,12.077,12.041,12.032,12.036,12.036,12.026,12.006,11.973,11.935,11.914,11.894],"wrist":[29.172,26.717,24.415,20.751,16.878,13.788,11.538,9.645,8.238,7.45,7.143,7.488,8.483,9.276,9.831,10.344,10.44,10.115,9.808,9.395,8.824,8.233,7.916,7.779,7.973,8.452,9.273,10.406,11.766,13.275,14.838,16.398,17.814,19.04,20.076,20.857,21.364,21.338,20.775,19.683,18.126,16.288,14.615,13.331,12.26,11.537,11.044,10.76,10.521,10.457,10.55,10.753,10.879,10.913,10.929,10.809,10.509,10.294,9.942,9.577,9.167,8.76,8.164,7.671,7.134,6.59,6.254,6.048,5.876,5.769,5.991,6.425,6.97,7.647,8.335,8.77,9.001,9.055,8.885,8.653,8.451,8.207,8.025,8.185,8.481,8.793,9.171,9.512,9.37,8.992,8.216,7.044,5.723,4.586,3.694,3.449,3.706,4.259,4.836,5.28,5.454,5.566,5.738,6.044,6.375,6.662,6.749,6.721,6.599,6.436,6.272,6.179,6.218,6.428,6.837,7.374,7.92,8.282,8.486,8.423,8.212,7.933,7.634,7.143,6.865,6.828,6.978,7.174,7.391,7.222,7.009,6.792,6.764,6.937,7.173,6.887,6.413,6.04,5.882,6.042,6.537,6.923,6.8,6.376,5.901,5.569,5.61,6.025,6.71,7.514,8.344,9.095,9.795,10.372,10.84,11.204,11.538,11.929,12.419,12.852,12.82,12.138,10.784,9.065,7.402,6.311,5.885,6.002,6.395,6.815,7.199,7.495,7.642,7.619,7.55,7.521,7.838,8.781,9.211,9.882,8.139,9.414,10.569,12.502,14.714,16.47,17.703,18.568,19.081,19.236,19.06,18.62,17.886,16.904,15.747,14.441,13.022,11.629,10.335,9.2,8.355,7.821,7.574,7.539,7.22,6.647,5.917,5.117,4.244,3.75,3.52,3.464,3.453,3.482,3.501,3.478,3.355,3.178,2.982,2.778,2.703,2.713,2.717,2.773,2.859,2.791,2.699,2.665,2.612,2.584,2.646,2.696,2.713,2.674,2.581,2.447,2.313,2.218,2.152,2.095,2.048,2.017,1.961,1.924,1.918,1.935,1.948,1.945,1.91,1.861,1.797,1.748,1.718,1.7,1.708,1.717,1.702,1.678,1.675,1.662,1.651,1.636,1.636,1.63,1.607,1.582,1.549,1.498,1.453,1.44,1.438,1.464,1.504,1.521,1.526,1.552,1.594,1.652,1.715,1.744,1.753,1.736,1.702,1.637,1.58,1.53,1.521,1.527,1.576,1.638,1.692,1.725,1.748,1.753,1.755,1.746,1.718,1.674,1.636,1.609,1.613,1.63,1.669,1.717,1.766,1.798,1.834,1.857,1.888,1.919,1.931,1.953,1.951,1.929,1.92,1.932,1.94,1.965,2.002,1.995,1.975,1.949,1.942,1.948,2.001,2.081,2.179,2.243,2.296,2.323,2.295,2.246,2.213,2.176,2.131,2.09,2.02,1.998,2.002,2.027,2.086,2.183,2.245,2.3,2.351,2.383,2.417,2.45,2.445,2.398,2.34,2.236,2.128,2.064,2.053,2.083,2.167,2.258,2.322,2.359,2.368,2.339,2.283,2.233,2.198,2.159,2.127,2.077,2.021,1.963,1.892,1.821,1.765,1.692,1.622,1.6,1.587,1.614,1.657,1.692,1.693,1.692,1.659,1.634,1.633,1.653,1.663,1.668,1.652,1.629,1.61,1.603,1.628,1.663,1.688,1.702,1.727,1.753,1.801,1.865,1.944,2.007,2.068,2.137,2.256,2.44,2.681,2.91,3.101,3.207,3.245,3.245,3.253,3.299,3.385,3.478,3.497,3.439,3.312,3.153,2.961,2.818,2.743,2.693,2.63,2.543,2.444,2.322,2.214,2.153,2.154,2.203,2.267,2.31,2.317,2.319,2.328,2.363,2.432,2.488,2.494,2.425,2.33,2.214,2.114,2.045,2.014,1.986,1.994,2.024,2.073,2.136,2.205,2.283,2.353,2.388,2.388,2.346,2.32,2.264]},"pos":{"global":[6.0,6.302,6.644,7.228,7.614,7.932,8.223,8.235,8.354,8.749,9.085,9.46,10.099,10.805,11.082,11.45,11.687,11.82,11.859,12.363,12.699,13.061,13.314,13.429,13.092,12.747,12.363,11.992,11.621,11.275,10.94,10.617,10.414,10.131,10.061,9.966,9.927,9.774,9.63,9.438,9.281,9.109,8.997,9.064,9.195,9.217,9.13,8.82,8.498,7.893,7.366,6.811,6.473,5.999,5.835,5.723,5.763,5.626,5.549,5.141,4.72,4.249,3.992,3.542,3.388,3.318,3.321,3.323,3.529,3.422,3.177,2.942,2.838,2.727,2.813,3.018,3.071,2.918,2.84,2.896,2.893,2.867,2.855,2.735,2.452,2.267,2.311,2.422,2.625,2.956,3.221,3.404,3.642,3.747,3.864,3.901,3.912,3.745,3.671,3.441,3.209,2.934,2.688,2.529,2.513,2.633,2.876,3.151,3.406,3.496,3.53,3.421,3.278,3.035,2.891,2.66,2.455,2.292,2.174,2.131,2.175,2.266,2.291,2.214,2.09,1.935,1.793,1.796,1.908,2.075,2.214,2.302,2.466,2.581,2.589,2.639,2.707,2.576,2.522,2.62,2.801,3.039,3.376,3.692,4.008,4.294,4.685,5.129,5.563,5.756,6.005,6.206,6.461,6.737,7.306,7.733,8.106,8.362,8.59,8.69,8.777,8.85,8.814,8.595,8.333,7.928,7.304,6.615,5.909,5.197,4.628,4.195,3.844,3.66,3.438,3.272,3.131,3.033,2.971,2.951,3.941,4.433,4.982,5.841,6.422,6.638,6.528,6.059,5.544,5.173,4.927,4.869,4.976,5.124,5.275,5.414,5.536,5.581,5.584,5.467,5.337,5.171,4.988,4.834,4.59,4.254,3.893,3.594,3.302,3.14,3.056,2.968,3.001,3.04,3.143,3.352,3.643,3.754,3.877,3.933,3.949,3.96,4.036,4.117,4.204,4.29,4.367,4.392,4.417,4.466,4.503,4.54,4.599,4.594,4.611,4.601,4.55,4.481,4.417,4.302,4.159,3.985,3.817,3.645,3.509,3.392,3.307,3.257,3.232,3.165,3.11,3.058,2.978,3.001,3.065,3.08,3.102,3.118,3.043,2.991,3.011,3.057,3.17,3.304,3.369,3.438,3.502,3.557,3.609,3.731,3.84,3.936,3.928,3.897,3.847,3.781,3.695,3.681,3.658,3.622,3.588,3.574,3.531,3.503,3.509,3.528,3.546,3.563,3.575,3.471,3.353,3.229,3.158,3.078,3.127,3.178,3.232,3.197,3.168,3.025,2.887,2.759,2.698,2.644,2.674,2.716,2.765,2.82,2.884,2.962,3.041,3.128,3.185,3.249,3.281,3.309,3.322,3.308,3.271,3.235,3.189,3.133,3.113,3.1,3.128,3.163,3.206,3.211,3.219,3.214,3.21,3.209,3.209,3.209,3.164,3.106,3.01,2.97,2.902,2.857,2.811,2.796,2.788,2.818,2.86,2.927,3.012,3.105,3.208,3.328,3.45,3.575,3.693,3.798,3.911,4.013,4.109,4.195,4.276,4.315,4.345,4.366,4.347,4.32,4.284,4.242,4.195,4.172,4.157,4.177,4.212,4.252,4.29,4.338,4.362,4.388,4.415,4.443,4.439,4.439,4.448,4.468,4.495,4.523,4.607,4.682,4.762,4.837,5.039,5.205,5.314,5.404,5.394,5.267,5.12,5.022,4.922,4.904,4.947,5.017,5.087,5.153,5.225,5.183,5.11,5.026,4.93,4.882,4.883,4.813,4.735,4.668,4.545,4.417,4.403,4.401,4.416,4.435,4.502,4.525,4.571,4.631,4.721,4.769,4.838,4.903,4.911,4.908,4.945,4.943,4.915,4.926,4.857,4.727,4.617,4.488,4.346,4.275,4.227,4.175,4.145,4.125,4.106,4.111,4.141,4.194,4.253,4.243,4.233,4.25,4.276,4.321,4.369,4.443,4.502,4.573,4.655,4.675,4.718,4.742],"wrist":[4.999,5.263,5.665,6.249,6.683,7.08,7.397,7.59,7.85,8.243,8.687,9.539,10.415,11.399,12.312,13.219,13.494,13.459,13.322,13.092,12.808,12.592,12.484,12.214,11.851,11.341,11.066,10.789,10.551,10.527,10.686,10.848,10.802,10.855,10.854,10.751,10.716,10.747,10.571,10.315,10.143,9.721,9.5,9.259,9.189,8.784,8.365,7.794,7.316,6.719,6.322,6.151,5.959,5.858,5.726,5.639,5.519,5.848,6.151,6.479,7.063,7.208,7.084,7.037,7.043,6.786,6.81,6.488,6.149,5.586,5.288,4.967,5.066,5.09,5.249,5.171,5.384,5.642,5.94,6.258,6.592,6.679,6.617,6.6,6.582,6.592,6.625,6.66,6.624,6.616,6.523,6.447,6.319,6.181,5.98,5.766,5.491,5.283,5.088,4.994,4.922,5.011,5.248,5.503,5.719,5.964,6.115,6.035,5.945,5.847,5.665,5.409,5.355,5.223,4.979,4.72,4.488,4.153,3.966,3.981,4.076,3.854,3.692,3.39,2.91,2.461,2.332,2.181,2.235,2.422,2.735,3.206,3.651,4.048,4.483,4.835,4.925,4.968,4.957,4.883,4.73,4.497,4.325,4.09,3.78,3.486,3.583,3.71,3.902,4.28,4.813,5.451,6.115,6.826,7.421,7.894,8.053,8.17,8.252,8.363,8.46,8.211,7.71,7.067,6.2,5.179,4.444,3.843,3.28,2.86,2.538,2.303,2.128,2.074,2.124,2.272,2.479,2.7,2.838,2.936,3.584,4.056,4.563,5.442,6.382,7.251,7.93,8.443,8.827,9.099,9.227,9.299,9.318,9.225,9.073,8.883,8.687,8.442,8.273,8.151,8.101,8.125,8.213,8.298,8.176,7.846,7.339,6.675,5.885,5.181,4.576,4.019,3.565,3.205,2.943,2.747,2.582,2.428,2.301,2.186,2.094,2.03,1.993,1.965,1.931,1.892,1.86,1.835,1.793,1.749,1.694,1.669,1.621,1.572,1.516,1.465,1.385,1.325,1.296,1.297,1.318,1.377,1.42,1.431,1.41,1.366,1.285,1.207,1.139,1.083,1.045,1.007,0.973,0.946,0.93,0.916,0.918,0.927,0.934,0.944,0.952,0.993,1.018,1.041,1.056,1.059,0.999,0.964,0.94,0.923,0.924,0.982,1.05,1.118,1.178,1.234,1.227,1.126,1.025,0.928,0.817,0.801,0.851,0.895,0.937,0.994,0.975,0.961,0.939,0.912,0.868,0.866,0.831,0.802,0.779,0.773,0.745,0.754,0.77,0.79,0.809,0.809,0.785,0.724,0.639,0.543,0.51,0.495,0.508,0.538,0.561,0.53,0.499,0.461,0.418,0.392,0.439,0.497,0.572,0.647,0.721,0.778,0.819,0.829,0.831,0.82,0.808,0.795,0.805,0.825,0.844,0.834,0.788,0.747,0.715,0.697,0.679,0.722,0.791,0.879,0.982,1.104,1.194,1.258,1.303,1.33,1.318,1.316,1.306,1.294,1.285,1.278,1.288,1.292,1.297,1.297,1.325,1.34,1.358,1.362,1.363,1.372,1.39,1.43,1.492,1.566,1.615,1.642,1.648,1.64,1.62,1.567,1.523,1.478,1.431,1.379,1.32,1.258,1.195,1.135,1.09,1.1,1.117,1.143,1.181,1.215,1.191,1.165,1.134,1.089,1.037,1.014,1.065,1.113,1.164,1.23,1.371,1.444,1.525,1.61,1.688,1.707,1.675,1.629,1.563,1.473,1.363,1.298,1.253,1.239,1.259,1.303,1.392,1.492,1.593,1.697,1.793,1.808,1.791,1.748,1.664,1.532,1.446,1.356,1.263,1.183,1.134,1.077,1.038,1.019,1.022,1.072,1.102,1.125,1.131,1.122,1.017,0.927,0.843,0.785,0.75,0.799,0.845,0.89,0.927,0.948,0.919,0.917,0.917,0.908,0.898,0.907,0.862,0.803,0.743,0.689,0.659,0.69,0.704,0.738]},"pel":{"global":[1.78,2.375,2.997,4.149,5.192,6.393,7.684,8.826,10.053,11.578,12.814,13.889,15.035,16.074,16.446,16.771,16.816,16.629,16.314,16.423,16.266,16.11,15.87,15.566,14.933,14.502,14.183,13.953,13.729,13.443,13.063,12.591,12.136,11.546,11.032,10.522,10.115,9.678,9.294,8.997,8.734,8.442,8.203,8.171,8.291,8.336,8.385,8.299,8.366,8.217,8.183,8.019,7.978,7.571,7.352,7.139,7.108,6.913,6.887,6.324,5.787,5.201,4.865,4.256,4.055,3.898,3.799,3.591,3.502,3.026,2.444,1.794,1.474,1.266,1.521,2.01,2.552,2.561,2.573,2.624,2.482,2.309,2.405,2.492,2.4,2.332,2.333,2.252,2.214,2.288,2.37,2.445,2.728,2.896,3.165,3.357,3.538,3.602,3.856,3.999,4.095,4.138,4.11,4.111,4.239,4.502,4.778,4.981,5.049,4.82,4.488,4.048,3.629,3.161,2.823,2.442,2.103,1.848,1.731,1.701,1.676,1.734,1.775,1.719,1.67,1.713,1.763,1.853,1.939,2.117,2.298,2.448,2.483,2.5,2.304,2.163,2.066,1.996,2.098,2.243,2.555,2.88,3.328,3.702,4.182,4.458,4.805,5.19,5.536,5.533,5.529,5.423,5.285,5.117,5.049,4.929,4.806,4.635,4.561,4.595,4.69,4.862,5.032,5.013,5.208,5.323,5.313,5.219,5.152,5.026,4.954,4.915,4.949,5.044,5.039,5.021,4.979,4.888,4.841,4.788,3.768,3.581,3.621,3.528,3.633,3.857,4.164,4.332,4.527,4.754,4.897,4.977,5.053,5.036,4.902,4.781,4.657,4.512,4.285,4.154,4.048,3.981,3.94,4.022,4.018,4.01,3.985,4.016,4.007,3.963,3.891,3.794,3.815,3.855,3.973,4.16,4.426,4.481,4.582,4.631,4.667,4.691,4.773,4.832,4.846,4.835,4.801,4.708,4.604,4.566,4.522,4.481,4.459,4.373,4.3,4.233,4.161,4.108,4.104,4.064,4.011,3.925,3.858,3.783,3.781,3.773,3.786,3.863,3.959,3.992,4.029,4.062,3.988,4.013,4.069,4.061,4.06,4.031,3.897,3.747,3.67,3.595,3.61,3.636,3.621,3.613,3.614,3.619,3.641,3.668,3.701,3.73,3.657,3.568,3.508,3.44,3.369,3.388,3.413,3.509,3.609,3.726,3.766,3.802,3.829,3.859,3.873,3.921,3.971,3.858,3.735,3.599,3.533,3.457,3.539,3.625,3.717,3.69,3.669,3.577,3.505,3.439,3.44,3.413,3.395,3.353,3.312,3.281,3.284,3.295,3.315,3.347,3.325,3.308,3.271,3.234,3.185,3.109,3.018,2.993,2.962,2.917,2.948,2.977,3.014,3.049,3.089,3.055,3.017,2.935,2.846,2.754,2.649,2.539,2.393,2.236,2.078,2.069,2.071,2.153,2.26,2.388,2.48,2.598,2.69,2.795,2.897,2.992,3.076,3.166,3.248,3.329,3.403,3.469,3.565,3.658,3.751,3.839,3.92,3.938,3.942,3.937,3.879,3.816,3.757,3.702,3.651,3.637,3.632,3.666,3.705,3.737,3.756,3.773,3.742,3.706,3.667,3.631,3.564,3.515,3.482,3.466,3.465,3.459,3.53,3.597,3.672,3.742,3.967,4.141,4.242,4.32,4.292,4.127,3.901,3.737,3.571,3.491,3.492,3.562,3.631,3.695,3.764,3.687,3.591,3.497,3.407,3.402,3.48,3.46,3.439,3.428,3.337,3.246,3.3,3.359,3.426,3.473,3.531,3.502,3.481,3.455,3.448,3.435,3.468,3.498,3.51,3.554,3.595,3.625,3.646,3.675,3.619,3.541,3.451,3.341,3.227,3.18,3.136,3.105,3.08,3.065,3.054,3.086,3.128,3.217,3.333,3.355,3.383,3.477,3.574,3.684,3.788,3.917,4.004,4.102,4.198,4.202,4.246,4.262],"wrist":[1.172,1.763,2.393,3.507,4.564,5.723,6.922,8.123,9.31,10.542,11.689,13.067,14.331,15.587,16.579,17.416,17.429,17.022,16.491,15.875,15.181,14.582,14.18,13.732,13.321,12.878,12.793,12.77,12.791,12.905,13.046,13.02,12.603,12.159,11.668,11.107,10.726,10.326,9.966,9.643,9.528,9.11,9.078,8.884,8.763,8.258,7.791,7.31,6.999,6.532,6.139,5.947,5.6,5.273,4.95,4.781,4.672,5.096,5.425,5.81,6.418,6.469,6.126,5.868,5.694,5.356,5.458,5.325,5.294,5.176,5.413,5.581,6.146,6.561,7.011,7.103,7.376,7.49,7.598,7.628,7.636,7.442,7.268,7.194,7.213,7.346,7.538,7.749,7.92,8.035,8.016,8.001,7.953,7.863,7.794,7.785,7.721,7.744,7.813,7.969,8.045,8.227,8.417,8.518,8.517,8.545,8.436,8.153,7.876,7.587,7.216,6.831,6.634,6.424,6.14,5.862,5.611,5.252,5.002,4.91,4.96,4.731,4.513,4.237,3.891,3.424,3.12,2.856,2.448,2.018,1.826,2.063,2.304,2.757,3.338,3.79,3.844,3.853,3.827,3.752,3.639,3.437,3.345,3.242,3.045,2.816,2.85,2.872,2.889,3.031,3.292,3.743,4.177,4.656,5.102,5.498,5.45,5.381,5.268,5.133,4.98,4.736,4.408,4.104,3.741,3.377,3.295,3.293,3.254,3.274,3.257,3.218,3.167,3.145,3.126,3.146,2.962,2.762,2.672,2.484,1.816,1.768,1.741,1.682,1.651,1.674,1.614,1.548,1.466,1.373,1.263,1.303,1.453,1.615,1.805,1.977,2.126,2.188,2.313,2.46,2.658,2.888,3.087,3.278,3.457,3.624,3.671,3.787,3.883,3.981,4.072,4.341,4.609,4.885,5.184,5.504,5.738,5.948,6.163,6.365,6.546,6.649,6.758,6.865,6.939,6.999,7.122,7.296,7.454,7.615,7.772,7.873,7.891,7.889,7.859,7.805,7.83,7.843,7.849,7.863,7.877,7.752,7.629,7.494,7.352,7.201,7.161,7.112,7.069,7.03,6.994,6.994,7.03,7.076,7.122,7.182,7.188,7.148,7.104,7.054,7.0,6.906,6.844,6.779,6.718,6.657,6.68,6.709,6.737,6.774,6.812,6.758,6.641,6.515,6.376,6.222,6.177,6.316,6.467,6.637,6.824,6.845,6.724,6.601,6.463,6.322,6.279,6.236,6.197,6.158,6.126,6.054,6.047,6.038,6.033,6.021,6.069,6.063,6.054,6.045,6.036,5.983,5.916,5.849,5.772,5.688,5.644,5.602,5.565,5.532,5.503,5.546,5.599,5.658,5.726,5.807,5.777,5.746,5.709,5.669,5.616,5.749,5.883,6.021,6.166,6.319,6.242,6.161,6.078,5.988,5.886,5.959,5.97,5.987,6.0,6.018,5.955,5.911,5.861,5.805,5.748,5.668,5.658,5.649,5.642,5.64,5.693,5.716,5.737,5.764,5.792,5.771,5.718,5.665,5.609,5.546,5.491,5.463,5.432,5.4,5.366,5.373,5.383,5.4,5.422,5.452,5.409,5.385,5.365,5.358,5.373,5.37,5.372,5.381,5.39,5.391,5.346,5.297,5.236,5.185,5.121,5.159,5.189,5.23,5.259,5.296,5.361,5.431,5.504,5.576,5.648,5.695,5.618,5.531,5.434,5.325,5.116,5.017,4.902,4.785,4.654,4.616,4.691,4.77,4.861,4.962,5.077,5.086,5.101,5.115,5.133,5.143,5.126,5.109,5.086,5.06,4.994,4.99,4.984,4.975,4.966,5.011,4.956,4.898,4.843,4.791,4.714,4.752,4.787,4.828,4.865,4.852,4.784,4.722,4.658,4.589,4.641,4.695,4.751,4.809,4.876,4.945,5.022,5.107,5.193,5.279,5.231,5.182,5.128,5.065,5.007,5.059,5.132,5.203,5.283,5.357,5.401,5.388,5.39,5.386]}},"trk":{"wrist":[["HERO-S",0,179],["GAC",180,459]],"global":[["HERO-S",0,459]]},"names":{"wrist":"Wrist for hand motion","global":"Global for hand motion"},"short":{"wrist":"Wrist","global":"Global"}};

  /* ---------------------------------------------------------------- wording added by this file */
  var T = { play: 'Play the figure animation', pause: 'Pause the figure animation', again: 'Play the figure animation again' };
  var LOOP_AT = 120;                               /* a moment's loops start with its tiles' rise (ms after the moment) */

  /* ---------------------------------------------------------------- timing (ms) */
  var EASE_IN = 'cubic-bezier(.16, 1, .3, 1)';     /* entrances */
  var EASE_TR = 'cubic-bezier(.65, 0, .35, 1)';    /* travel */
  var CHIPS = 0, BARS = 650, BAR_DUR = 1500, ROW_LAG = 130;
  var SWEEP = 2550, SWEEP_DUR = 6500;              /* playhead 0 -> 9.2 s, even pace */
  var COUNT = SWEEP + SWEEP_DUR + 100, COUNT_DUR = 950;
  var RISE = 900, TILE_LAG = 90;

  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var created = [], listeners = [], observers = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function el(tag, cls, parent) { var e = d.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); created.push(e); return e; }
  function now() { return w.performance ? performance.now() : Date.now(); }

  var tEnd = DATA.tEnd, tHand = DATA.tHand, N = DATA.n;
  var xOf = function (t) { return t / tEnd; };         /* fraction of the plot width */
  function yFrac(mk, v) { var m = DATA.metrics[mk]; return 1 - (Math.log(v) - Math.log(m.lo)) / (Math.log(m.hi) - Math.log(m.lo)); }
  function trkAt(c, s) { var iv = DATA.trk[c]; for (var i = 0; i < iv.length; i++) if (s >= iv[i][1] && s <= iv[i][2]) return iv[i][0]; return iv[iv.length - 1][0]; }
  /* inverse of a CSS cubic-bezier in x: the time fraction at which progress reaches p */
  function bezierTimeAt(p, x1, y1, x2, y2) {
    var bx = function (u) { return 3 * u * (1 - u) * (1 - u) * x1 + 3 * u * u * (1 - u) * x2 + u * u * u; };
    var by = function (u) { return 3 * u * (1 - u) * (1 - u) * y1 + 3 * u * u * (1 - u) * y2 + u * u * u; };
    var lo = 0, hi = 1;
    for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (by(m) < p) lo = m; else hi = m; }
    return bx((lo + hi) / 2);
  }

  /* ---------------------------------------------------------------- the block */
  var board, chart, panels = [], axisPl, ctl, btn = null, btnR = null, ends = [];
  function build() {
    board = $('.fhw-board');
    chart = $('.fhw-chart');
    ctl = $('.fhw-ctl');
    axisPl = $('.fhw-axis .fhw-pl');
    $$('.fhw-pan').forEach(function (row) {
      var mk = row.getAttribute('data-m'), pl = $('.fhw-pl', row);
      if (!DATA.metrics[mk] || !DATA.series[mk]) throw new Error('fhw: chart ' + mk);
      panels.push({ mk: mk, row: row, pl: pl, rv: $('.fhw-rv', row), cv: $('.fhw-cv', row), vs: $$('.fhw-vs', row), end: $$('.fhw-end', row) });
    });
    if (!board || !chart || !ctl || !axisPl || panels.length !== 3) throw new Error('fhw: block incomplete');
    ends = $$('.fhw-end b').map(function (b) { return { b: b, v: parseFloat(b.getAttribute('data-v')), txt: b.textContent }; });
    /* hover layer */
    panels.forEach(function (p) {
      p.xh = el('i', 'fhw-xh', p.pl);
      p.hd = { wrist: el('i', 'fhw-hd', p.pl), global: el('i', 'fhw-hd', p.pl) };
      p.tip = el('div', 'fhw-tip', p.pl);
    });
  }
  function makeButton() {
    /* play again (left), pause / play (right) */
    btnR = el('button', 'fhw-btn', ctl);
    btnR.type = 'button';
    btnR.setAttribute('data-i', 'again');
    btnR.setAttribute('aria-label', T.again);
    btnR.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-again" d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';
    on(btnR, 'click', onReplay);
    btn = el('button', 'fhw-btn', ctl);
    btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/></svg>';
    on(btn, 'click', onButton);
  }

  /* ---------------------------------------------------------------- the snapshot loops */
  var groups = [], loopsBlocked = false;
  function buildLoops() {
    $$('.fhw-grp').forEach(function (g) {
      var vids = $$('.fhw-im > video', g), s = g.getAttribute('data-s');
      /* (a moment without loops, e.g. stills, still rises with the story and is revealed when looked at) */
      vids.forEach(function (v) { v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = true; v.controls = false; });
      var o = { g: g, ims: $$('.fhw-im', g), vids: vids, at: SWEEP + SWEEP_DUR * xOf(parseFloat(s)) + LOOP_AT, reached: true, vis: false, seen: [], on: false, token: 0, sync: 0, anims: [] };
      groups.push(o);
      if (vids.length) on(vids[0], 'timeupdate', function () { drift(o); }, { passive: true });
    });
    if (!groups.length) return;
    /* a moment is on screen when one of its tiles is (>= 15 %): the tiles are observed, not the group, because on
       phones the tiles of the two moments share rows (the group boxes are display: contents there) */
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        groups.forEach(function (o) { var i = o.ims.indexOf(en.target); if (i >= 0) o.seen[i] = en.isIntersecting && en.intersectionRatio >= 0.15; });
      });
      groups.forEach(function (o) { o.vis = o.seen.some(Boolean); });
      revealSeen();
      syncLoops(false);
    }, { threshold: [0, 0.15, 0.5] });
    groups.forEach(function (o) { o.ims.forEach(function (m) { io.observe(m); }); });
    observers.push(io);
  }
  /* tiles looked at while the charts (and their playhead) are off screen do not wait for the playhead (phones: the
     snapshots sit a screen below the charts): that moment's tiles rise now and its loops start */
  var extra = [];
  function chartOn() {   /* >= 10 % of the charts (at least 48 px) shows below the page's bar (64 px) */
    var r = chart.getBoundingClientRect(), vh = w.innerHeight || d.documentElement.clientHeight;
    var seen = Math.min(r.bottom, vh) - Math.max(r.top, 64);
    return seen >= Math.max(48, 0.1 * r.height);
  }
  function revealSeen() {
    if (!(st === 'playing' || st === 'hold' || st === 'paused' || st === 'idle')) return;
    if (!groups.some(function (o) { return !o.reached && o.vis; }) || chartOn()) return;
    var hit = false;
    groups.forEach(function (o) {
      if (o.reached || !o.vis) return;
      o.reached = true; hit = true;
      o.g.classList.remove('is-wait');
      var d0 = Infinity;
      o.anims.forEach(function (a) { d0 = Math.min(d0, a.effect.getTiming().delay || 0); });
      o.anims.forEach(function (a) {
        var i = anims.indexOf(a), e = a.effect.target, k = a.effect.getKeyframes(), t = a.effect.getTiming();
        if (i >= 0) anims.splice(i, 1);
        a.cancel();
        if (!e) return;
        /* the same rise, now (kept out of the story's clock, pause and replay) */
        var b = e.animate(k, { duration: t.duration, delay: Math.max(0, (t.delay || 0) - d0), easing: t.easing, fill: 'backwards' });
        extra.push(b);
      });
      o.anims = [];
    });
    if (hit) syncLoops(false);
  }
  function loopsOn() { return !userPaused && !loopsBlocked; }
  function wanted(o) { return o.reached && o.vis && loopsOn() && (st === 'playing' || st === 'ended' || st === 'static'); }
  /* start / stop what should (not) play now; direct: inside a click (play at once, so a blocked browser allows it) */
  function syncLoops(direct) {
    groups.forEach(function (o) {
      var want = wanted(o);
      if (want && !o.on) startGroup(o, direct);
      else if (!want && o.on) stopGroup(o);
    });
    setBtn();
  }
  function playVid(v) {
    var p;
    try { p = v.play(); } catch (e) { return; }
    if (p && typeof p.catch === 'function') p.catch(function (err) {
      if (err && err.name === 'NotAllowedError') { loopsBlocked = true; syncLoops(false); }   /* e.g. low-power mode: posters, play button */
    });
  }
  function startGroup(o, direct) {
    o.on = true;
    var my = ++o.token, done = false;
    var go = function () {   /* together, from the leader's time (0 the first time: the poster's moment) */
      if (done || my !== o.token || !o.on || !o.vids.length) return;
      done = true;
      var t = o.vids[0].currentTime || 0;
      o.vids.forEach(function (v) { if (Math.abs((v.currentTime || 0) - t) > 0.04) { try { v.currentTime = t; } catch (e) {} } });
      o.vids.forEach(playVid);
    };
    var pending = direct ? [] : o.vids.filter(function (v) { return v.readyState < 3; });
    if (!pending.length) { go(); return; }
    var left = pending.length;
    pending.forEach(function (v) {
      v.addEventListener('canplay', function () { if (--left <= 0) go(); }, { once: true });
      if (v.preload !== 'auto') v.preload = 'auto';   /* preload="none" until it is first wanted */
    });
    setTimeout(go, 1500);
  }
  function stopGroup(o) {
    o.on = false; o.token++;
    o.vids.forEach(function (v) { if (!v.paused) v.pause(); });
  }
  function resetLoops() { /* replay: back to the moment (hidden then: the tiles rise again when the story gets there) */
    groups.forEach(function (o) {
      stopGroup(o); o.reached = false;
      o.vids.forEach(function (v) { if (v.readyState > 0 && v.currentTime) { try { v.currentTime = 0; } catch (e) {} } });
    });
  }
  /* the three files of a moment have the same length: once a second, a loop that drifted > 0.1 s re-joins the first */
  function drift(o) {
    var L = o.vids[0], t = now();
    if (!o.on || L.paused || t - o.sync < 1000) return;
    o.sync = t;
    var lt = L.currentTime, dur = L.duration;
    if (!(dur > 0)) return;
    o.vids.forEach(function (v, i) {
      if (!i || v.paused || v.seeking || v.readyState < 3) return;
      var dd = v.currentTime - lt;
      dd -= dur * Math.round(dd / dur);
      if (Math.abs(dd) > 0.1) { try { v.currentTime = (lt + 0.02) % dur; } catch (e) {} }
    });
  }

  /* ---------------------------------------------------------------- the story as Web Animations */
  var anims = [], master = null, st = 'static', userPaused = false, raf = 0, phs = [], pill = null;
  function A(e, kf, o) {
    var a = e.animate(kf, { duration: o.dur, delay: o.delay || 0, easing: o.easing || 'linear', fill: o.fill || 'backwards' });
    anims.push(a);
    return a;
  }
  var rise = function (dy, x) {
    x = x || '0';
    return [{ opacity: 0, transform: 'translate3d(' + x + ',' + dy + 'px,0)' }, { opacity: 1, transform: x === '0' ? 'none' : 'translate3d(' + x + ',0,0)' }];
  };
  var wipeY = [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }];

  function makePlayheads() {
    /* one per chart (line + a dot on each two-run mean) and one on the time axis (the time label) */
    panels.forEach(function (p) {
      var box = el('div', 'fhw-phw', p.pl);
      el('i', 'fhw-phl', box);
      var dots = [];
      ['global', 'wrist'].forEach(function (c) {
        var yb = el('div', 'fhw-pdy', box);
        var trks = DATA.trk[c].map(function (iv) { return iv[0]; });
        trks.forEach(function (k, i) { var dot = el('i', 'fhw-pd ' + (k === 'GAC' ? 'is-gac' : 'is-hs'), yb); dots.push({ dot: dot, c: c, k: k, i: i, n: trks.length, yb: yb }); });
      });
      phs.push({ box: box, dots: dots, p: p });
    });
    var gb = $('.fhw-req[data-c="wrist"] .fhw-b-gac');
    if (gb) el('i', 'fhw-sheen', gb);
    var box = el('div', 'fhw-phw', axisPl);
    pill = el('span', 'fhw-pill', box);
    pill.textContent = '0.0 s';
    phs.push({ box: box, dots: [] });
  }

  function story() {
    var reqRows = $$('.fhw-req');
    /* 1 request rows: segment names and weight chips, then the bars fill along time */
    $$('.fhw-sg').forEach(function (e, i) { A(e, rise(6, '-50%'), { dur: 700, delay: CHIPS + i * 120, easing: EASE_IN }); });
    reqRows.forEach(function (row, r) {
      $$('.fhw-chip', row).forEach(function (e, i) { A(e, rise(6), { dur: 700, delay: CHIPS + 60 + r * 140 + i * 110, easing: EASE_IN }); });
      var bars = $('.fhw-bars', row), inner = $('.fhw-bars-in', row), t0 = BARS + r * ROW_LAG;
      A(bars, [{ transform: 'translate3d(-100%,0,0)' }, { transform: 'none' }], { dur: BAR_DUR, delay: t0, easing: EASE_TR });
      A(inner, [{ transform: 'translate3d(100%,0,0)' }, { transform: 'none' }], { dur: BAR_DUR, delay: t0, easing: EASE_TR });
    });
    /* the bar front reaches 3.6 s: the dashed handover line drops through every row, the GAC bar lights up */
    var tHandover = BARS + BAR_DUR * bezierTimeAt(xOf(tHand), .65, 0, .35, 1);
    $$('.fhw-v36').forEach(function (e, i) { A(e, wipeY, { dur: 520, delay: tHandover + i * 45, easing: EASE_IN }); });
    var sheen = $('.fhw-sheen');
    /* ... and once the GAC bar has filled, it lights up: one sheen sweeps across it */
    if (sheen) A(sheen, [{ opacity: 1, transform: 'translate3d(-100%,0,0)' }, { opacity: 1, transform: 'translate3d(334%,0,0)' }],
      { dur: 760, delay: BARS + BAR_DUR - 60, easing: EASE_TR, fill: 'none' });
    /* 2 the playhead sweep; the curves (and the bands) are revealed right behind it */
    $$('.fhw-key').forEach(function (k) { A(k, [{ opacity: 0 }, { opacity: 1 }], { dur: 600, delay: SWEEP - 450, easing: EASE_IN }); });
    panels.forEach(function (p) {
      A(p.rv, [{ transform: 'translate3d(-100%,0,0)' }, { transform: 'none' }], { dur: SWEEP_DUR, delay: SWEEP });
      A(p.cv, [{ transform: 'translate3d(100%,0,0)' }, { transform: 'none' }], { dur: SWEEP_DUR, delay: SWEEP });
    });
    var fadeIn = 260 / (SWEEP_DUR + 260 + 450), fadeOut = 1 - 450 / (SWEEP_DUR + 260 + 450);
    phs.forEach(function (ph) {
      A(ph.box, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(100%,0,0)' }], { dur: SWEEP_DUR, delay: SWEEP, fill: 'both' });
      A(ph.box, [{ opacity: 0 }, { opacity: 1, offset: fadeIn }, { opacity: 1, offset: fadeOut }, { opacity: 0 }], { dur: SWEEP_DUR + 260 + 450, delay: SWEEP - 260, fill: 'none' });
      /* each dot rides its request's plotted two-run mean (one keyframe per control step) */
      var byY = {};
      ph.dots.forEach(function (o) {
        if (!byY[o.c]) {
          byY[o.c] = true;
          var ser = DATA.series[ph.p.mk][o.c], kf = [];
          for (var s = 0; s < N; s++) kf.push({ transform: 'translate3d(0,' + (yFrac(ph.p.mk, ser[s]) * 100).toFixed(2) + '%,0)', offset: s / N });
          kf.push({ transform: kf[N - 1].transform, offset: 1 });
          A(o.yb, kf, { dur: SWEEP_DUR, delay: SWEEP, fill: 'both' });
        }
        if (o.n > 1) { /* the wrist request changes tracker at 3.6 s: the dot changes colour there */
          var iv = DATA.trk[o.c][o.i], a = iv[1] / N, b = Math.min(1, (iv[2] + 1) / N), kf2 = [];
          var eps = 0.0008;
          kf2.push({ opacity: a <= 0 ? 1 : 0, offset: 0 });
          if (a > 0) { kf2.push({ opacity: 0, offset: a - eps }); kf2.push({ opacity: 1, offset: a }); }
          if (b < 1) { kf2.push({ opacity: 1, offset: b - eps }); kf2.push({ opacity: 0, offset: b }); }
          kf2.push({ opacity: b < 1 ? 0 : 1, offset: 1 });
          A(o.dot, kf2, { dur: SWEEP_DUR, delay: SWEEP, fill: 'both' });
        }
      });
    });
    /* 3 the two marked moments: dotted line, bold time, and that moment's snapshots */
    ['6.0', '8.3'].forEach(function (s) {
      var at = SWEEP + SWEEP_DUR * xOf(parseFloat(s));
      panels.forEach(function (p, i) {
        p.vs.forEach(function (v) { if (v.getAttribute('data-s') === s) A(v, wipeY, { dur: 560, delay: at + i * 70, easing: EASE_IN }); });
      });
      var lab = $('.fhw-atm[data-s="' + s + '"]');
      if (lab) A(lab, [{ opacity: 0, transform: 'translate3d(-50%,4px,0) scale(.86)' }, { opacity: 1, transform: 'translate3d(-50%,0,0)' }], { dur: 520, delay: at, easing: EASE_IN });
      var grp = $('.fhw-grp[data-s="' + s + '"]'), o = null;
      groups.forEach(function (q) { if (q.g === grp) o = q; });
      if (grp) {
        var ga = [A($('.fhw-gt', grp), [{ opacity: .3 }, { opacity: 1 }], { dur: 500, delay: at, easing: EASE_IN })];
        /* each tile rises as one unit: the tile (poster, then its loop), its label 60 ms later */
        $$('.fhw-tile', grp).forEach(function (tile, i) {
          var t1 = at + 120 + i * TILE_LAG, m = $('.fhw-im', tile), lab = $('.fhw-tl', tile);
          if (m) ga.push(A(m, [{ opacity: 0, transform: 'translate3d(0,14px,0) scale(1.03)' }, { opacity: 1, transform: 'none' }], { dur: RISE + 250, delay: t1, easing: EASE_IN }));
          if (lab) ga.push(A(lab, rise(8), { dur: 600, delay: t1 + 60, easing: EASE_IN }));
        });
        if (o) { o.anims = ga; grp.classList.add('is-wait'); }
      }
    });
    /* 4 the hand-motion means at the right */
    panels.forEach(function (p, i) {
      p.end.forEach(function (e, j) { A(e, [{ opacity: 0, transform: 'translate3d(-8px,0,0)' }, { opacity: 1, transform: 'none' }], { dur: COUNT_DUR + 120, delay: COUNT + i * 60 + j * 40, easing: EASE_IN }); });
    });
    /* the story's clock: the animation that ends last (its currentTime runs from 0 at the start, pauses with the rest) */
    var total = -1;
    anims.forEach(function (a) { var t = a.effect.getComputedTiming().endTime; if (t > total) { total = t; master = a; } });
    master.onfinish = function () { if (master && master.playState === 'finished') ended(); };
  }

  function fixEnds() { /* the numbers keep their final width while they count (no shift) */
    ends.forEach(function (o) { o.b.textContent = o.txt; o.b.style.minWidth = ''; });
    ends.forEach(function (o) { o.b.style.minWidth = (Math.ceil(o.b.getBoundingClientRect().width * 4) / 4) + 'px'; });
  }
  function setEnds(final) { ends.forEach(function (o) { o.b.textContent = final ? o.txt : (0).toFixed(1); }); }

  function cancelAll() {
    anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    extra.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    anims = []; extra = [];
    groups.forEach(function (o) { o.anims = []; });
    under(-1);
    if (master) { master.onfinish = null; master = null; }
    stopLoop();
  }
  /* set up the start state (paused at 0); play() starts it */
  function arm() {
    cancelAll();
    resetLoops();
    fixEnds();
    setEnds(false);
    story();
    anims.forEach(function (a) { a.pause(); });
    setState('idle');
  }
  function playAll() { anims.forEach(function (a) { a.play(); }); extra.forEach(function (a) { if (a.playState === 'paused') a.play(); }); axLabs = null; setState('playing'); loop(); }
  function pauseAll(as) { anims.forEach(function (a) { a.pause(); }); extra.forEach(function (a) { if (a.playState === 'running') a.pause(); }); stopLoop(); setState(as); }
  function finishAll() { cancelAll(); setEnds(true); setState(btn ? 'ended' : 'static'); }
  function ended() { cancelAll(); setEnds(true); setState('ended'); }

  function setState(s) {
    st = s;
    root.setAttribute('data-st', s);
    if (s === 'ended' || s === 'static') groups.forEach(function (o) { o.reached = true; o.g.classList.remove('is-wait'); o.anims = []; });   /* the final state */
    syncLoops(false);
  }
  function setBtn() {
    if (!btn) return;
    var moving = st === 'playing' || st === 'hold' || ((st === 'ended' || st === 'static') && loopsOn());
    var i = moving ? 'pause' : 'play';
    if (btn.getAttribute('data-i') !== i) { btn.setAttribute('data-i', i); btn.setAttribute('aria-label', moving ? T.pause : T.play); }
  }
  /* pause / play: the story while it runs, the loops after it (or with reduced motion) */
  function onButton() {
    if (st === 'playing') { userPaused = true; pauseAll('paused'); return; }
    if (st === 'paused' || st === 'idle') { userPaused = false; loopsBlocked = false; if (vis) playAll(); else setState('hold'); return; }
    if (st === 'hold') { userPaused = true; setState('paused'); return; }
    if (loopsOn()) { userPaused = true; syncLoops(false); }
    else { userPaused = false; loopsBlocked = false; syncLoops(true); }
  }
  /* play again from the start */
  function onReplay() {
    userPaused = false; loopsBlocked = false;
    if (!phs.length) makePlayheads();
    if (!watching) watch();
    arm();
    playAll();
  }

  /* text that follows the story: the playhead's time label (a timer at each 0.1 s step of figure time) and the
     count-up (one requestAnimationFrame loop, for about 1 s). The story clock is the time since the last animation's
     start time, read once per start: reading currentTime, or running a frame loop all along, would make the
     browser bring styles up to date every frame */
  var lastPill = '', t0 = null, timer = 0;
  function clock() { return master ? (master.currentTime || 0) : Infinity; }
  function loop() {
    if (raf || timer) return;
    t0 = null;
    var m = master;
    if (m && m.ready) m.ready.then(function () { if (m === master && st === 'playing' && m.startTime !== null) { t0 = m.startTime; if (!raf && !timer) tick(); } });
  }
  function tick() {
    raf = 0; timer = 0;
    if (st !== 'playing' || t0 === null) return;
    var c = now() - t0, step = SWEEP_DUR / (tEnd * 10), hit = false;
    groups.forEach(function (o) { if (!o.reached && c >= o.at) { o.reached = true; hit = true; o.g.classList.remove('is-wait'); } });
    if (hit) syncLoops(false);
    var k = Math.max(0, Math.min(tEnd * 10, Math.floor((c - SWEEP) / step + 1e-6)));
    var txt = (k / 10).toFixed(1) + ' s';
    if (txt !== lastPill && pill) { pill.textContent = txt; lastPill = txt; }
    under(c < SWEEP - 260 || c > SWEEP + SWEEP_DUR + 450 ? -1 : Math.max(0, Math.min(1, (c - SWEEP) / SWEEP_DUR)));
    if (c >= COUNT) {
      var q = Math.min(1, (c - COUNT) / COUNT_DUR), e = 1 - Math.pow(1 - q, 3);
      ends.forEach(function (o) { var s = q >= 1 ? o.txt : (o.v * e).toFixed(1); if (o.b.textContent !== s) o.b.textContent = s; });
      if (q < 1) raf = w.requestAnimationFrame(tick);
      return;
    }
    var next = c < SWEEP ? SWEEP : c < SWEEP + SWEEP_DUR ? SWEEP + (k + 1) * step : COUNT;
    timer = setTimeout(tick, Math.max(8, Math.min(next, COUNT) - c + 2));
  }
  function stopLoop() { if (raf) { w.cancelAnimationFrame(raf); raf = 0; } if (timer) { clearTimeout(timer); timer = 0; } }
  /* the time pill rides the axis: the tick labels it would cover fade out while it passes */
  var axLabs = null, axW = 0, pillHalf = 0;
  function measureAxis() {
    axW = axisPl.clientWidth;
    pillHalf = pill ? Math.max(18, pill.offsetWidth / 2) : 22;
    var r0 = axisPl.getBoundingClientRect().left;
    axLabs = $$('.fhw-at', axisPl).concat($$('.fhw-axis .fhw-lab')).map(function (e) {
      var r = e.getBoundingClientRect();
      return { e: e, x: r.left + r.width / 2 - r0, hw: r.width / 2, on: e.classList.contains('is-under') };
    });
  }
  function under(f) {   /* f: the pill's place on the axis (0-1), -1: no pill */
    if (!axLabs) { if (f < 0) return; measureAxis(); }
    axLabs.forEach(function (l) {
      var u = f >= 0 && l.hw > 0 && Math.abs(l.x - f * axW) < l.hw + pillHalf + 4;
      if (u !== l.on) { l.on = u; l.e.classList.toggle('is-under', u); }
    });
  }

  /* ---------------------------------------------------------------- when it plays */
  var vis = false, watching = false;
  var LIVE = { playing: 1, hold: 1, idle: 1, paused: 1 };
  function watch() {
    watching = true;
    /* the viewport extended far upwards: the figure 'enters' it whenever it ends up above the screen, also by an
       instant jump (a link to a later section, find in page, a scrollbar drag) that never shows it */
    var up = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting && en.boundingClientRect.bottom < 0 && LIVE[st]) finishAll(); });
    }, { rootMargin: '100000px 0px 0px 0px', threshold: 0 });
    up.observe(root);
    observers.push(up);
    /* the charts are 'on screen' for the snapshot reveal when >= 10 % of them shows below the page's bar (64 px) */
    var cv = new IntersectionObserver(function () { revealSeen(); }, { rootMargin: '-64px 0px 0px 0px', threshold: [0, 0.05, 0.1, 0.2, 0.3] });
    cv.observe(chart);
    observers.push(cv);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (en.target === root) {
          vis = en.isIntersecting;
          /* scrolled past (above the screen) before it ended: rest in the final state */
          if (!en.isIntersecting && en.boundingClientRect.bottom < 0 && LIVE[st]) { finishAll(); return; }
          if (!vis && st === 'playing') pauseAll('hold');
          else if (vis && st === 'hold' && !userPaused) playAll();
        } else if (en.target === chart) {
          if (st === 'idle' && !userPaused && en.isIntersecting && en.intersectionRatio >= 0.42) { vis = true; playAll(); }
        }
      });
      revealSeen();
    }, { threshold: [0, 0.2, 0.42, 0.6] });
    io.observe(root);
    io.observe(chart);
    observers.push(io);
  }

  /* ---------------------------------------------------------------- hover / tap read-out */
  var hov = { on: false, p: null, rect: null, touch: false };
  var phone = w.matchMedia ? w.matchMedia('(max-width: 640px)') : null;   /* the stacked layout (fhw.css) */
  function revealedT() {
    if (st === 'idle') return -1;
    if (st === 'playing' || st === 'paused' || st === 'hold') { var c = clock(); return Math.max(0, Math.min(1, (c - SWEEP) / SWEEP_DUR)) * tEnd; }
    return tEnd;
  }
  function fmt(v) { return v >= 1 ? v.toFixed(1) : v.toFixed(2); }
  function show(p, clientX) {
    var r = p.pl.getBoundingClientRect();
    if (!r.width) return;
    var tMax = revealedT();
    if (tMax < 0.02) { hide(); return; }
    var t = Math.max(0, Math.min(tMax, (clientX - r.left) / r.width * tEnd));
    var s = Math.max(0, Math.min(N - 1, Math.round(t * DATA.hz), Math.floor(tMax * DATA.hz + 1e-6)));
    var fx = s / DATA.hz / tEnd;
    root.classList.add('is-x');
    panels.forEach(function (q) {
      var W = q.pl.clientWidth, Hh = q.pl.clientHeight, x = fx * W;
      q.xh.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      ['wrist', 'global'].forEach(function (c) {
        var v = DATA.series[q.mk][c][s], k = trkAt(c, s);
        q.hd[c].style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + (yFrac(q.mk, v) * Hh).toFixed(1) + 'px,0)';
        q.hd[c].style.setProperty('--c', k === 'GAC' ? 'var(--fhw-gac)' : 'var(--fhw-hs)');
      });
      if (q !== p) q.tip.classList.remove('is-on');
    });
    var m = DATA.metrics[p.mk], rows = '', docked = !!(phone && phone.matches);
    ['wrist', 'global'].forEach(function (c) {
      var v = DATA.series[p.mk][c][s], k = trkAt(c, s);
      rows += '<span class="fhw-tip-n"><i style="--c:' + (k === 'GAC' ? 'var(--fhw-gac)' : 'var(--fhw-hs)') + '"></i>' + (docked ? DATA.short[c] : DATA.names[c]) + '</span>' +
        '<span class="fhw-tip-k">' + k + '</span><span class="fhw-tip-v">' + fmt(v) + m.unit + '</span>';
    });
    p.tip.innerHTML = '<span class="fhw-tip-t">' + (s / DATA.hz).toFixed(2) + ' s</span><span class="fhw-tip-r">' + rows + '</span>';
    var W = p.pl.clientWidth, x = fx * W, left = 0;
    if (!docked) {   /* beside the crosshair: right of it in the left part, left of it past 55 % (off the end labels) */
      var tw = p.tip.offsetWidth;
      left = x > 0.55 * W ? x - 14 - tw : x + 14;
      if (left + tw > W) left = x - 14 - tw;
      if (left < 0) left = Math.max(0, Math.min(W - tw, x - tw / 2));
    }
    p.tip.style.transform = 'translate3d(' + left.toFixed(1) + 'px,0,0)';
    p.tip.classList.add('is-on');
    hov.on = true; hov.p = p;
  }
  function hide() {
    if (!hov.on) return;
    hov.on = false; hov.p = null;
    root.classList.remove('is-x');
    panels.forEach(function (q) { q.tip.classList.remove('is-on'); });
  }
  function bindHover() {
    panels.forEach(function (p) {
      on(p.pl, 'pointermove', function (e) { if (e.pointerType === 'mouse' || hov.touch) show(p, e.clientX); }, { passive: true });
      on(p.pl, 'pointerdown', function (e) { hov.touch = e.pointerType !== 'mouse'; show(p, e.clientX); });
      on(p.pl, 'pointerup', function (e) { if (e.pointerType !== 'mouse') hov.touch = false; });
      on(p.pl, 'pointercancel', function () { hov.touch = false; });
      on(p.pl, 'pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    });
    /* a tap anywhere else ends a touch read-out */
    on(d, 'pointerdown', function (e) { if (hov.on && e.pointerType !== 'mouse' && !panels.some(function (p) { return p.pl.contains(e.target); })) hide(); }, { passive: true });
    on(d, 'keydown', function (e) { if (e.key === 'Escape') hide(); });
    on(w, 'resize', hide, { passive: true });
  }

  /* ---------------------------------------------------------------- init, teardown */
  function teardown() {
    try { cancelAll(); } catch (e) {}
    try { groups.forEach(stopGroup); } catch (e) {}
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    observers.forEach(function (o) { o.disconnect(); });
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    ends.forEach(function (o) { o.b.textContent = o.txt; o.b.style.minWidth = ''; });
    root.classList.remove('is-x');
    root.removeAttribute('data-st');
  }
  function init() {
    if (!DATA) throw new Error('fhw: no data');
    root.__fhw = true;
    build();
    bindHover();
    var canAnim = typeof root.animate === 'function' && 'IntersectionObserver' in w && !!w.requestAnimationFrame;
    var reduce = !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!canAnim) { setState('static'); return; }   /* posters */
    makeButton();
    if (reduce) userPaused = true;                   /* posters until play is pressed */
    buildLoops();
    on(w, 'beforeprint', function () { if (st !== 'static' && st !== 'ended') finishAll(); });
    if (reduce) { setState('static'); return; }     /* final state; play starts the loops, play again the story */
    /* already on screen when this runs (a reload further down): no start-over, it rests in the final state */
    var r = root.getBoundingClientRect(), vh = w.innerHeight || d.documentElement.clientHeight;
    if (r.top < vh && r.bottom > 0) { setState('ended'); return; }
    if (r.bottom <= 0) { setState('ended'); return; }   /* already scrolled past (e.g. opened at a later section) */
    makePlayheads();
    arm();
    watch();
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { if (st === 'idle') { fixEnds(); setEnds(false); } });
  }
  try { init(); w.__fhwReady = true; }
  catch (err) {
    try { teardown(); } catch (e2) {}
    if (w.console && console.error) console.error('fhw.js:', err);
  }
})();
