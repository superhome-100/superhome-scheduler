const defaultTheme = require('tailwindcss/defaultTheme');

const config = {
	content: [
		'./src/**/*.{html,js,svelte,ts}',
		'./node_modules/flowbite-svelte/**/*.{html,js,svelte,ts}'
	],

	theme: {
		screens: {
			xs: '412px',
			...defaultTheme.screens
		},
		extend: {
			colors: {
				'pool-bg-from': '#286c70',
				'pool-bg-to': '#347d81',
				'pool-fg': '#FFFFFF',
				'openwater-bg-from': '#335e77', //'#1D4ED8', //'#3CD4BE',
				'openwater-bg-to': '#527489', // '#06B6D4',
				'openwater-fg': '#FFFFFF', //'#1D293A',
				'classroom-bg-from': '#565874', //'#000', //'#9F123B',
				'classroom-bg-to': '#716c86', //'#FB7185', //'#FDE047'
				'classroom-fg': '#FFFFFF',
				'root-bg-light': '#FFFFFF',
				'root-bg-dark': '#17222d',
				'status-pending': '#FFFF00',
				'status-confirmed': '#00FF00',
				'status-rejected': '#FF0000',
				'status-canceled_with_fee': '#FCAD03',
				'status-canceled': '#4f4f50'
			}
		}
	},
	darkMode: 'media',
	plugins: [require('flowbite/plugin'), require('daisyui')]
};

module.exports = config;
