import type { Dish } from '../types/inventory';

export const restaurantMenu: Dish[] = [
  {
    id: 'dish-salmon-steak',
    name: 'Стейк из лосося с томатами черри',
    category: 'Горячие блюда',
    price: 1290,
    ingredients: [
      { productId: 'prod-salmon', productName: 'Филе лосося охлаждённое (кг)', amountPerPortion: 0.35 },
      { productId: 'prod-tomato', productName: 'Томаты черри (кг)', amountPerPortion: 0.15 },
    ],
  },
  {
    id: 'dish-caprese',
    name: 'Салат Капрезе с моцареллой',
    category: 'Салаты и закуски',
    price: 680,
    ingredients: [
      { productId: 'prod-mozzarella', productName: 'Сыр моцарелла (кг)', amountPerPortion: 0.2 },
      { productId: 'prod-tomato', productName: 'Томаты черри (кг)', amountPerPortion: 0.25 },
    ],
  },
  {
    id: 'dish-tartare',
    name: 'Тартар из охлаждённого лосося',
    category: 'Холодные закуски',
    price: 890,
    ingredients: [
      { productId: 'prod-salmon', productName: 'Филе лосося охлаждённое (кг)', amountPerPortion: 0.25 },
    ],
  },
  {
    id: 'dish-truffle-risotto',
    name: 'Ризотто с чёрным трюфелем и пармезаном',
    category: 'Горячие блюда',
    price: 1150,
    ingredients: [
      { productId: 'prod-truffle', productName: 'Трюфельная паста (кг)', amountPerPortion: 0.05 },
      { productId: 'prod-mozzarella', productName: 'Сыр моцарелла (кг)', amountPerPortion: 0.15 },
    ],
  },
];