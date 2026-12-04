import { BaseSeeder } from '@adonisjs/lucid/seeders'
import User from '#models/user'

/**
 * Crée le premier administrateur s'il n'existe pas.
 * node ace db:seed
 * Mot de passe : variable ADMIN_PASSWORD, sinon « ChangezMoi2026! » (à changer à la première connexion).
 */
export default class extends BaseSeeder {
  async run() {
    const existe = await User.findBy('login', 'admin')
    if (existe) return
    await User.create({
      login: 'admin',
      nom: 'Administrateur',
      password: process.env.ADMIN_PASSWORD || 'ChangezMoi2026!',
      role: 'admin',
      actif: true,
    })
  }
}
